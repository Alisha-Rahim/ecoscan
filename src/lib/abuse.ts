import "server-only";

import { createHash } from "node:crypto";
import jpeg from "jpeg-js";
import { createServerSupabaseClient } from "@/lib/supabase-server";

export const MAX_DAILY_SCANS = 20;
export const MAX_GLOBAL_DAILY_SCANS = 500;
export const MAX_DAILY_POINTS = 100;
export const RATE_LIMIT_MAX_REQUESTS = 10;
export const RATE_LIMIT_WINDOW_MS = 60_000;
const DHASH_SIMILARITY_THRESHOLD = 6; // max Hamming distance out of 64 bits

function parsePositiveIntEnv(
  rawValue: string | undefined,
  fallback: number,
): number {
  const parsed = Number.parseInt(rawValue ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getPerUserDailyScanLimit(): number {
  return parsePositiveIntEnv(
    process.env.PER_USER_DAILY_SCAN_LIMIT,
    MAX_DAILY_SCANS,
  );
}

export function getGlobalDailyScanLimit(): number {
  return parsePositiveIntEnv(
    process.env.GLOBAL_DAILY_SCAN_LIMIT,
    MAX_GLOBAL_DAILY_SCANS,
  );
}

const rateLimitStore = new Map<string, number[]>();

/**
 * Sliding-window per-user rate limiter (10 requests per minute).
 */
export function checkUserRateLimit(key: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const timestamps = (rateLimitStore.get(key) ?? []).filter(
    (ts) => ts > windowStart,
  );

  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldestInWindow = timestamps[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldestInWindow + RATE_LIMIT_WINDOW_MS - now) / 1000),
    );
    rateLimitStore.set(key, timestamps);
    return { allowed: false, retryAfterSeconds };
  }

  timestamps.push(now);
  rateLimitStore.set(key, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Computes a 64-bit difference hash (dHash) for JPEG images, falling back to
 * SHA-256 for other image formats.
 */
export function computePerceptualHash(imageBuffer: Buffer): string {
  try {
    const decoded = jpeg.decode(imageBuffer, { useTArray: true });
    const { width, height, data } = decoded;
    if (width >= 9 && height >= 8) {
      const gridW = 9;
      const gridH = 8;
      const gray: number[] = [];

      for (let gy = 0; gy < gridH; gy++) {
        const y = Math.min(
          height - 1,
          Math.floor(((gy + 0.5) * height) / gridH),
        );
        for (let gx = 0; gx < gridW; gx++) {
          const x = Math.min(
            width - 1,
            Math.floor(((gx + 0.5) * width) / gridW),
          );
          const idx = (y * width + x) * 4;
          const lum =
            0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          gray.push(lum);
        }
      }

      const bitChars: string[] = [];
      for (let gy = 0; gy < gridH; gy++) {
        for (let gx = 0; gx < gridW - 1; gx++) {
          const left = gray[gy * gridW + gx];
          const right = gray[gy * gridW + gx + 1];
          bitChars.push(left > right ? "1" : "0");
        }
      }

      let hex = "";
      for (let i = 0; i < bitChars.length; i += 4) {
        const nibble = parseInt(bitChars.slice(i, i + 4).join(""), 2);
        hex += nibble.toString(16);
      }

      return `dhash:${hex}`;
    }
  } catch {
    // Non-JPEG or malformed JPEG; fall back to cryptographic hash
  }

  const sha = createHash("sha256").update(imageBuffer).digest("hex");
  return `sha256:${sha}`;
}

function hammingDistanceHex(hexA: string, hexB: string): number {
  let count = 0;
  for (let i = 0; i < hexA.length; i++) {
    let xor = parseInt(hexA[i], 16) ^ parseInt(hexB[i], 16);
    while (xor > 0) {
      count += xor & 1;
      xor >>= 1;
    }
  }
  return count;
}

export function isSimilarImageHash(hashA: string, hashB: string): boolean {
  if (hashA.startsWith("dhash:") && hashB.startsWith("dhash:")) {
    const hexA = hashA.slice("dhash:".length);
    const hexB = hashB.slice("dhash:".length);
    if (hexA.length === 16 && hexB.length === 16) {
      return hammingDistanceHex(hexA, hexB) <= DHASH_SIMILARITY_THRESHOLD;
    }
  }

  return hashA === hashB;
}

function getStartOfUtcDayIso(): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  ).toISOString();
}

/**
 * Logs a rejected scan or check-in attempt to `public.abuse_flags`.
 */
export async function logAbuseFlag(params: {
  userId?: string | null;
  route: string;
  reason: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    const supabase = createServerSupabaseClient();
    await supabase.from("abuse_flags").insert({
      user_id: params.userId ?? null,
      route: params.route,
      reason: params.reason,
      metadata: params.metadata ?? null,
    });
  } catch {
    // Never fail the request if abuse flag logging fails
  }
}

export async function hasRecentSimilarScan(
  userId: string,
  imageHash: string,
): Promise<boolean> {
  try {
    const supabase = createServerSupabaseClient();
    const twentyFourHoursAgo = new Date(
      Date.now() - 24 * 60 * 60 * 1000,
    ).toISOString();

    const { data, error } = await supabase
      .from("scans")
      .select("image_hash")
      .eq("user_id", userId)
      .gte("created_at", twentyFourHoursAgo)
      .not("image_hash", "is", null);

    if (error || !data) {
      return false;
    }

    return (data as Array<{ image_hash: string | null }>).some(
      (row) => row.image_hash && isSimilarImageHash(imageHash, row.image_hash),
    );
  } catch {
    return false;
  }
}

export async function getDailyScanCount(userId: string): Promise<number> {
  try {
    const supabase = createServerSupabaseClient();
    const { count, error } = await supabase
      .from("scans")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", getStartOfUtcDayIso());

    if (error || typeof count !== "number") {
      return 0;
    }

    return count;
  } catch {
    return 0;
  }
}

export async function getGlobalDailyScanCount(): Promise<number> {
  try {
    const supabase = createServerSupabaseClient();
    const { count, error } = await supabase
      .from("scans")
      .select("id", { count: "exact", head: true })
      .gte("created_at", getStartOfUtcDayIso());

    if (error || typeof count !== "number") {
      return 0;
    }

    return count;
  } catch {
    return 0;
  }
}

export async function getDailyPointsEarned(userId: string): Promise<number> {
  try {
    const supabase = createServerSupabaseClient();
    const { data, error } = await supabase
      .from("points_ledger")
      .select("points")
      .eq("user_id", userId)
      .gt("points", 0)
      .gte("created_at", getStartOfUtcDayIso());

    if (error || !data) {
      return 0;
    }

    return (data as Array<{ points: number }>).reduce(
      (sum, row) => sum + row.points,
      0,
    );
  } catch {
    return 0;
  }
}
