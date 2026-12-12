import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const VALID_CATEGORIES = new Set([
  "plastic",
  "paper",
  "metal",
  "glass",
  "biodegradable",
  "electronic",
  "hazardous",
]);

const MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

interface ClassifyItem {
  name: string;
  category: string;
  confidence: number;
}

interface ClassifyResponse {
  items?: ClassifyItem[];
  error?: string;
}

interface AccuracyRow {
  file: string;
  expected: string;
  detected: string;
  confidence: string;
  match: string;
}

function getExpectedCategory(filename: string): string | null {
  const baseName = path.parse(filename).name.toLowerCase();
  const prefix = baseName.split(/[_\-\s.]/)[0];
  return VALID_CATEGORIES.has(prefix) ? prefix : null;
}

async function main() {
  const photosDir = path.resolve(process.cwd(), "test-photos");
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const apiUrl = process.env.SCAN_API_URL ?? `${baseUrl}/api/classify`;

  let entries: string[];
  try {
    entries = await readdir(photosDir);
  } catch {
    console.error(`Folder not found: ${photosDir}`);
    console.error(
      "Create a 'test-photos' folder with images named like 'plastic_bottle1.jpg'.",
    );
    process.exit(1);
  }

  const imageFiles = entries.filter((file) => {
    const ext = path.extname(file).toLowerCase();
    return ext in MIME_TYPES;
  });

  if (imageFiles.length === 0) {
    console.log("No supported images (.jpg, .jpeg, .png, .webp) found in test-photos.");
    return;
  }

  const rows: AccuracyRow[] = [];
  let evaluatedCount = 0;
  let matchCount = 0;

  for (const file of imageFiles) {
    const expected = getExpectedCategory(file);
    if (!expected) {
      rows.push({
        file,
        expected: "invalid-prefix",
        detected: "skipped",
        confidence: "-",
        match: "SKIP",
      });
      continue;
    }

    evaluatedCount += 1;
    const ext = path.extname(file).toLowerCase();
    const mimeType = MIME_TYPES[ext];
    const filePath = path.join(photosDir, file);
    const buffer = await readFile(filePath);

    const formData = new FormData();
    formData.append(
      "image",
      new Blob([new Uint8Array(buffer)], { type: mimeType }),
      file,
    );

    try {
      const response = await fetch(apiUrl, {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as ClassifyResponse;
      if (!response.ok) {
        rows.push({
          file,
          expected,
          detected: `error (${response.status}): ${payload.error ?? "request failed"}`,
          confidence: "-",
          match: "NO",
        });
        continue;
      }

      const items = payload.items ?? [];
      const topItem = items[0];
      const detected = topItem ? topItem.category : "none";
      const confidence = topItem
        ? `${Math.round(topItem.confidence * 100)}%`
        : "-";
      const isMatch = items.some((item) => item.category === expected);

      if (isMatch) {
        matchCount += 1;
      }

      rows.push({
        file,
        expected,
        detected,
        confidence,
        match: isMatch ? "YES" : "NO",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "network error";
      rows.push({
        file,
        expected,
        detected: `error: ${message}`,
        confidence: "-",
        match: "NO",
      });
    }
  }

  console.table(rows);

  if (evaluatedCount === 0) {
    console.log("No valid test files evaluated.");
    return;
  }

  const accuracy = ((matchCount / evaluatedCount) * 100).toFixed(1);
  console.log(
    `\nOverall accuracy: ${matchCount}/${evaluatedCount} (${accuracy}%)`,
  );
}

void main();
