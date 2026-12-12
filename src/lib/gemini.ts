import "server-only";

import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";
import { logGeminiCall } from "@/lib/logger";
import { DetectedItemSchema, WASTE_CATEGORIES } from "@/types";

const GeminiClassifyResponseSchema = z.object({
  items: z.array(DetectedItemSchema),
});

export type GeminiClassifyResponse = z.infer<
  typeof GeminiClassifyResponseSchema
>;

const MODEL_ID = "gemini-3.5-flash-lite";

const CLASSIFY_PROMPT = `You are a waste classification assistant.
Analyze the photo and detect every visible waste or disposable object (multiple objects if present).
Classify each item into EXACTLY ONE of these 7 categories:
${WASTE_CATEGORIES.join(", ")}

Respond with valid JSON ONLY (no markdown, no code fences, no extra text) in this exact shape:
{
  "items": [
    {
      "name": "short item name",
      "category": "one of the 7 categories above",
      "material": "specific material, e.g. PET plastic, aluminum, cardboard",
      "confidence": 0.95
    }
  ]
}

Rules:
- "confidence" must be a number between 0 and 1.
- If the photo contains no waste items, respond with: { "items": [] }`;

function extractJsonText(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function getGeminiModel() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  return genAI.getGenerativeModel({
    model: MODEL_ID,
    generationConfig: {
      responseMimeType: "application/json",
    },
  });
}

/**
 * Classifies waste items in a base64-encoded image using Gemini Vision.
 * Validates the JSON response with Zod and retries once if validation fails.
 */
export async function classifyWasteImage(
  base64Data: string,
  mimeType: string,
): Promise<GeminiClassifyResponse> {
  const startedAt = Date.now();
  const model = getGeminiModel();
  const maxAttempts = 2;
  let lastErrorMessage = "Failed to classify image.";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await model.generateContent([
        CLASSIFY_PROMPT,
        {
          inlineData: {
            data: base64Data,
            mimeType,
          },
        },
      ]);

      const rawText = result.response.text();
      const jsonText = extractJsonText(rawText);

      const parsedJson: unknown = JSON.parse(jsonText);
      const validated = GeminiClassifyResponseSchema.safeParse(parsedJson);

      if (validated.success) {
        logGeminiCall({
          model: MODEL_ID,
          durationMs: Date.now() - startedAt,
          success: true,
          itemCount: validated.data.items.length,
        });
        return validated.data;
      }

      lastErrorMessage = `Invalid AI response format: ${validated.error.issues
        .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
        .join("; ")}`;
    } catch (err) {
      if (err instanceof SyntaxError) {
        lastErrorMessage = "AI response was not valid JSON.";
      } else {
        lastErrorMessage =
          err instanceof Error ? err.message : "Gemini request failed.";
      }
    }
  }

  logGeminiCall({
    model: MODEL_ID,
    durationMs: Date.now() - startedAt,
    success: false,
    error: lastErrorMessage,
  });

  throw new Error(`Classification failed after retry. ${lastErrorMessage}`);
}
