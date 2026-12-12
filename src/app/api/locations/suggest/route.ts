import { NextResponse } from "next/server";
import { z } from "zod";
import { checkUserRateLimit, logAbuseFlag } from "@/lib/abuse";
import { getAuthenticatedUser } from "@/lib/supabase-auth-server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { WasteCategorySchema } from "@/types";

const SuggestLocationSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    type: z.enum([
      "recycling center",
      "compost point",
      "e-waste drop-off",
      "hazardous waste facility",
      "general bin",
    ]),
    acceptedCategories: z.array(WasteCategorySchema).min(1),
    address: z.string().trim().max(240).optional(),
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) =>
      (data.latitude !== undefined && data.longitude !== undefined) ||
      Boolean(data.address && data.address.length >= 3),
    {
      message: "Provide either a map position or an address.",
    },
  );

async function geocodeAddress(
  address: string,
): Promise<{ latitude: number; longitude: number } | null> {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`,
    {
      headers: {
        "User-Agent": "EcoScan/1.0",
      },
    },
  );

  if (!response.ok) {
    return null;
  }

  const results = (await response.json()) as Array<{
    lat: string;
    lon: string;
  }>;
  const first = results[0];
  if (!first) {
    return null;
  }

  const latitude = Number(first.lat);
  const longitude = Number(first.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }

  return { latitude, longitude };
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  const rateKey =
    user?.id ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "anonymous";

  const rateLimit = checkUserRateLimit(`suggest:${rateKey}`);
  if (!rateLimit.allowed) {
    await logAbuseFlag({
      userId: user?.id ?? null,
      route: "/api/locations/suggest",
      reason: "Rate limit exceeded (10 requests/minute)",
    });
    return NextResponse.json(
      { error: "Too many requests. Please wait a minute and try again." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = SuggestLocationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message || "Invalid location suggestion.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const { name, type, acceptedCategories, address, note } = parsed.data;
  let { latitude, longitude } = parsed.data;

  if ((latitude === undefined || longitude === undefined) && address) {
    const geocoded = await geocodeAddress(address);
    if (!geocoded) {
      return NextResponse.json(
        {
          error:
            "Could not find coordinates for that address. Try tapping the map instead.",
        },
        { status: 400 },
      );
    }
    latitude = geocoded.latitude;
    longitude = geocoded.longitude;
  }

  try {
    const supabase = createServerSupabaseClient();
    const { data, error } = await supabase
      .from("locations")
      .insert({
        name,
        type,
        latitude,
        longitude,
        accepted_categories: acceptedCategories,
        opening_hours: "Hours pending verification",
        last_verified: new Date().toISOString(),
        approved: false,
        address: address || null,
        note: note || null,
      })
      .select("id, name, approved")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ location: data }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save location suggestion.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
