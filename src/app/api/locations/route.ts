import { NextResponse } from "next/server";
import { z } from "zod";
import { haversineDistanceKm } from "@/lib/helpers";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { WasteCategorySchema } from "@/types";

const MAX_LOCATIONS = 20;

const LocationsQuerySchema = z.object({
  latitude: z.coerce.number().finite().min(-90).max(90),
  longitude: z.coerce.number().finite().min(-180).max(180),
  category: WasteCategorySchema.optional(),
  radius: z.coerce.number().finite().positive().max(20000).optional(),
});

interface LocationRow {
  id: string;
  name: string;
  type: string;
  latitude: number;
  longitude: number;
  accepted_categories: string[];
  opening_hours: string;
  last_verified: string;
  approved: boolean;
}

function getOptionalParam(
  searchParams: URLSearchParams,
  key: string,
): string | undefined {
  const value = searchParams.get(key);
  if (value === null || value.trim() === "") {
    return undefined;
  }
  return value.trim();
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const parsed = LocationsQuerySchema.safeParse({
    latitude: getOptionalParam(searchParams, "latitude"),
    longitude: getOptionalParam(searchParams, "longitude"),
    category: getOptionalParam(searchParams, "category"),
    radius: getOptionalParam(searchParams, "radius"),
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid query parameters.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const { latitude, longitude, category, radius } = parsed.data;

  try {
    const supabase = createServerSupabaseClient();
    let query = supabase
      .from("locations")
      .select(
        "id, name, type, latitude, longitude, accepted_categories, opening_hours, last_verified, approved",
      )
      .eq("approved", true);

    if (category) {
      query = query.contains("accepted_categories", [category]);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = (data ?? []) as LocationRow[];

    const locations = rows
      .map((row) => {
        const distanceKm = haversineDistanceKm(
          latitude,
          longitude,
          row.latitude,
          row.longitude,
        );

        return {
          id: row.id,
          name: row.name,
          type: row.type,
          latitude: row.latitude,
          longitude: row.longitude,
          acceptedCategories: row.accepted_categories,
          openingHours: row.opening_hours,
          lastVerified: row.last_verified,
          distance: Math.round(distanceKm * 100) / 100,
        };
      })
      .filter((loc) => (radius !== undefined ? loc.distance <= radius : true))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, MAX_LOCATIONS);

    return NextResponse.json({ locations });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch locations.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
