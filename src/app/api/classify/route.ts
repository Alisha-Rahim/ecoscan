import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkUserRateLimit,
  computePerceptualHash,
  getDailyPointsEarned,
  getDailyScanCount,
  getGlobalDailyScanCount,
  getGlobalDailyScanLimit,
  getPerUserDailyScanLimit,
  hasRecentSimilarScan,
  logAbuseFlag,
  MAX_DAILY_POINTS,
} from "@/lib/abuse";
import { classifyWasteImage } from "@/lib/gemini";
import { logApiError } from "@/lib/logger";
import { enrichDetectedItems } from "@/lib/material-rules";
import { addPoints } from "@/lib/points";
import { getAuthenticatedUser } from "@/lib/supabase-auth-server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { EnrichedScanResultSchema } from "@/types";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB (within Vercel's 4.5 MB request body limit)

const JsonImageBodySchema = z.object({
  image: z.string().trim().min(1),
  mimeType: z.string().trim().optional(),
});

async function parseImageFromRequest(
  request: Request,
): Promise<{ buffer: Buffer; base64Data: string; mimeType: string }> {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("image");

    if (!(file instanceof Blob)) {
      throw new Error("Please select or capture an image before scanning.");
    }

    const mimeType = file.type || "image/jpeg";
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new Error(
        "Unsupported image format. Please use a JPEG, PNG, or WebP photo.",
      );
    }

    if (file.size === 0) {
      throw new Error("The selected image is empty. Please try another photo.");
    }

    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error("Image is too large. Please use a photo under 4 MB.");
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    return {
      buffer,
      base64Data: buffer.toString("base64"),
      mimeType,
    };
  }

  if (contentType.includes("application/json")) {
    const rawBody = (await request.json()) as unknown;
    const parsedBody = JsonImageBodySchema.safeParse(rawBody);
    if (!parsedBody.success) {
      throw new Error("Please provide a valid image payload.");
    }

    const dataUrlMatch = parsedBody.data.image.match(
      /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/,
    );
    const mimeType = dataUrlMatch
      ? dataUrlMatch[1]
      : (parsedBody.data.mimeType ?? "image/jpeg");
    const base64Data = dataUrlMatch ? dataUrlMatch[2] : parsedBody.data.image;

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new Error(
        "Unsupported image format. Please use a JPEG, PNG, or WebP photo.",
      );
    }

    const buffer = Buffer.from(base64Data, "base64");
    if (buffer.byteLength === 0) {
      throw new Error("The selected image is empty. Please try another photo.");
    }
    if (buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new Error("Image is too large. Please use a photo under 4 MB.");
    }

    return { buffer, base64Data, mimeType };
  }

  throw new Error("Please upload a valid image file.");
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  const rateKey =
    user?.id ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "anonymous";

  const rateLimit = checkUserRateLimit(`classify:${rateKey}`);
  if (!rateLimit.allowed) {
    await logAbuseFlag({
      userId: user?.id ?? null,
      route: "/api/classify",
      reason: "Rate limit exceeded (10 requests/minute)",
      metadata: { retryAfterSeconds: rateLimit.retryAfterSeconds },
    });
    return NextResponse.json(
      {
        error:
          "You're scanning a bit too fast. Please wait a minute and try again.",
      },
      { status: 429 },
    );
  }

  let imagePayload: { buffer: Buffer; base64Data: string; mimeType: string };
  try {
    imagePayload = await parseImageFromRequest(request);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Invalid image upload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const globalLimit = getGlobalDailyScanLimit();
  const globalScans = await getGlobalDailyScanCount();
  if (globalScans >= globalLimit) {
    await logAbuseFlag({
      userId: user?.id ?? null,
      route: "/api/classify",
      reason: `Global daily scan limit reached (${globalLimit}/day)`,
      metadata: { globalScans },
    });
    return NextResponse.json(
      {
        error:
          "EcoScan has reached its daily scan capacity. Please try again tomorrow!",
      },
      { status: 429 },
    );
  }

  const imageHash = computePerceptualHash(imagePayload.buffer);

  if (user) {
    const perUserLimit = getPerUserDailyScanLimit();
    const dailyScans = await getDailyScanCount(user.id);
    if (dailyScans >= perUserLimit) {
      await logAbuseFlag({
        userId: user.id,
        route: "/api/classify",
        reason: `Daily scan limit reached (${perUserLimit}/day)`,
        metadata: { dailyScans },
      });
      return NextResponse.json(
        {
          error: `You've reached your daily limit of ${perUserLimit} scans. Come back tomorrow!`,
        },
        { status: 429 },
      );
    }

    const duplicateRecent = await hasRecentSimilarScan(user.id, imageHash);
    if (duplicateRecent) {
      await logAbuseFlag({
        userId: user.id,
        route: "/api/classify",
        reason: "Duplicate or very similar image uploaded within 24 hours",
        metadata: { imageHash },
      });
      return NextResponse.json(
        {
          error:
            "It looks like you already scanned this item in the last 24 hours. Try scanning a different item!",
        },
        { status: 409 },
      );
    }
  }

  try {
    const classification = await classifyWasteImage(
      imagePayload.base64Data,
      imagePayload.mimeType,
    );

    const enrichedItems = await enrichDetectedItems(classification.items);

    let scanId: string | null = null;
    let pointsEarned = 0;

    if (user && enrichedItems.length > 0) {
      try {
        const supabase = createServerSupabaseClient();
        const { data: insertedScan } = await supabase
          .from("scans")
          .insert({
            user_id: user.id,
            result_json: { items: enrichedItems },
            image_hash: imageHash,
          })
          .select("id")
          .single();

        scanId = insertedScan?.id ?? null;

        const dailyPoints = await getDailyPointsEarned(user.id);
        const remainingAllowance = Math.max(0, MAX_DAILY_POINTS - dailyPoints);
        const pointsToAward = Math.min(10, remainingAllowance);

        if (pointsToAward > 0) {
          await addPoints(user.id, pointsToAward, "Waste scan", scanId);
          pointsEarned = pointsToAward;
        }
      } catch {
        // Do not fail classification if scan/points insert fails
      }
    }

    const scanResult = EnrichedScanResultSchema.parse({
      scanId,
      items: enrichedItems,
      isAuthenticated: Boolean(user),
      pointsEarned,
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json(scanResult);
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : "Unknown error";
    const status = rawMessage.includes("GEMINI_API_KEY") ? 500 : 502;
    logApiError({
      route: "/api/classify",
      status,
      message: rawMessage,
      userId: user?.id ?? null,
    });

    const friendlyMessage = rawMessage.includes("GEMINI_API_KEY")
      ? "The AI scanner is not configured yet. Please check the server API key."
      : "We couldn't analyze that photo right now. Please try again in a moment.";

    return NextResponse.json({ error: friendlyMessage }, { status });
  }
}
