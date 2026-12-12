import { NextResponse } from "next/server";
import { z } from "zod";
import {
  checkUserRateLimit,
  getDailyPointsEarned,
  logAbuseFlag,
  MAX_DAILY_POINTS,
} from "@/lib/abuse";
import { haversineDistanceKm } from "@/lib/helpers";
import { logApiError } from "@/lib/logger";
import { addPoints } from "@/lib/points";
import { getAuthenticatedUser } from "@/lib/supabase-auth-server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

const MAX_CHECKIN_DISTANCE_METERS = 100;
const POINTS_PER_VERIFIED_ITEM = 10;

const CheckinRequestSchema = z.object({
  scanId: z.string().uuid(),
  locationId: z.string().uuid(),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});

interface ScanRow {
  id: string;
  user_id: string;
  result_json: {
    items?: Array<{ category?: string }>;
  } | null;
}

interface LocationRow {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  accepted_categories: string[];
  approved: boolean;
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to check in and earn points." },
      { status: 401 },
    );
  }

  const rateLimit = checkUserRateLimit(`checkin:${user.id}`);
  if (!rateLimit.allowed) {
    await logAbuseFlag({
      userId: user.id,
      route: "/api/checkin",
      reason: "Rate limit exceeded (10 requests/minute)",
      metadata: { retryAfterSeconds: rateLimit.retryAfterSeconds },
    });
    return NextResponse.json(
      {
        error:
          "You're making requests too quickly. Please wait a minute and try again.",
      },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid check-in request. Please try again." },
      { status: 400 },
    );
  }

  const parsed = CheckinRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Please provide a valid scan, disposal location, and your current location.",
      },
      { status: 400 },
    );
  }

  const { scanId, locationId, latitude, longitude } = parsed.data;

  try {
    const supabase = createServerSupabaseClient();

    // 1. Verify scan exists and belongs to the logged-in user
    const { data: scanData, error: scanError } = await supabase
      .from("scans")
      .select("id, user_id, result_json")
      .eq("id", scanId)
      .maybeSingle();

    if (scanError) {
      return NextResponse.json(
        { error: "We couldn't verify your scan right now. Please try again." },
        { status: 500 },
      );
    }
    if (!scanData) {
      return NextResponse.json(
        { error: "We couldn't find that scan." },
        { status: 404 },
      );
    }

    const scan = scanData as ScanRow;
    if (scan.user_id !== user.id) {
      await logAbuseFlag({
        userId: user.id,
        route: "/api/checkin",
        reason: "Attempted check-in for another user's scan",
        metadata: { scanId, locationId },
      });
      return NextResponse.json(
        { error: "You can only check in for your own scans." },
        { status: 403 },
      );
    }

    // 2. Verify location exists, is approved, and user is within 100 meters
    const { data: locationData, error: locationError } = await supabase
      .from("locations")
      .select("id, name, latitude, longitude, accepted_categories, approved")
      .eq("id", locationId)
      .maybeSingle();

    if (locationError) {
      return NextResponse.json(
        {
          error:
            "We couldn't verify the disposal location right now. Please try again.",
        },
        { status: 500 },
      );
    }
    if (!locationData || !(locationData as LocationRow).approved) {
      return NextResponse.json(
        { error: "That disposal location is not available." },
        { status: 404 },
      );
    }

    const location = locationData as LocationRow;
    const distanceMeters =
      haversineDistanceKm(
        latitude,
        longitude,
        location.latitude,
        location.longitude,
      ) * 1000;

    if (distanceMeters > MAX_CHECKIN_DISTANCE_METERS) {
      await logAbuseFlag({
        userId: user.id,
        route: "/api/checkin",
        reason: "Check-in attempted outside 100m radius",
        metadata: {
          scanId,
          locationId,
          distanceMeters: Math.round(distanceMeters),
        },
      });
      return NextResponse.json(
        {
          error: `Move a little closer—you need to be within ${MAX_CHECKIN_DISTANCE_METERS} meters of ${location.name} to check in.`,
        },
        { status: 400 },
      );
    }

    // 3. Verify the location accepts at least one scanned item category
    const scannedItems = scan.result_json?.items ?? [];
    const acceptedSet = new Set(location.accepted_categories);
    const verifiedItems = scannedItems.filter(
      (item) =>
        typeof item.category === "string" && acceptedSet.has(item.category),
    );

    if (verifiedItems.length === 0) {
      await logAbuseFlag({
        userId: user.id,
        route: "/api/checkin",
        reason: "Location does not accept scanned item categories",
        metadata: { scanId, locationId },
      });
      return NextResponse.json(
        {
          error: `${location.name} doesn't accept the scanned item type. Try another disposal point on the map.`,
        },
        { status: 400 },
      );
    }

    // 4. Verify the user has not already checked in for this scan
    const { data: existingCheckin, error: checkinLookupError } = await supabase
      .from("points_ledger")
      .select("id")
      .eq("user_id", user.id)
      .eq("scan_id", scanId)
      .not("location_id", "is", null)
      .maybeSingle();

    if (checkinLookupError) {
      return NextResponse.json(
        { error: "We couldn't verify your check-in status. Please try again." },
        { status: 500 },
      );
    }
    if (existingCheckin) {
      await logAbuseFlag({
        userId: user.id,
        route: "/api/checkin",
        reason: "Duplicate check-in attempted for scan",
        metadata: { scanId, locationId },
      });
      return NextResponse.json(
        { error: "You've already checked in for this scan." },
        { status: 409 },
      );
    }

    // 5. Enforce daily points cap (100 points/day) and award points
    const dailyPoints = await getDailyPointsEarned(user.id);
    if (dailyPoints >= MAX_DAILY_POINTS) {
      await logAbuseFlag({
        userId: user.id,
        route: "/api/checkin",
        reason: `Daily points cap reached (${MAX_DAILY_POINTS}/day)`,
        metadata: { dailyPoints, scanId, locationId },
      });
      return NextResponse.json(
        {
          error: `You've reached the daily maximum of ${MAX_DAILY_POINTS} points. Come back tomorrow to earn more!`,
        },
        { status: 429 },
      );
    }

    const requestedPoints = verifiedItems.length * POINTS_PER_VERIFIED_ITEM;
    const pointsEarned = Math.min(
      requestedPoints,
      MAX_DAILY_POINTS - dailyPoints,
    );

    const entry = await addPoints(
      user.id,
      pointsEarned,
      `Disposal check-in at ${location.name}`,
      scanId,
      locationId,
    );

    return NextResponse.json({
      ok: true,
      pointsEarned,
      verifiedItemsCount: verifiedItems.length,
      distanceMeters: Math.round(distanceMeters),
      entry,
    });
  } catch (err) {
    logApiError({
      route: "/api/checkin",
      status: 500,
      message: err instanceof Error ? err.message : "Unknown check-in error",
      userId: user.id,
    });
    return NextResponse.json(
      { error: "Something went wrong during check-in. Please try again." },
      { status: 500 },
    );
  }
}
