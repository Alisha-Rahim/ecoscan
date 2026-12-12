import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

interface LocationSeedRow {
  name: string;
  type: string;
  latitude: number;
  longitude: number;
  accepted_categories: string[];
  opening_hours: string;
  last_verified: string;
}

async function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  try {
    const content = await readFile(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }
      const eqIndex = trimmed.indexOf("=");
      if (eqIndex === -1) {
        continue;
      }
      const key = trimmed.slice(0, eqIndex).trim();
      const value = trimmed.slice(eqIndex + 1).trim();
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  } catch {
    // .env.local is optional if env vars are already set in the environment
  }
}

async function main() {
  await loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    supabaseUrl.startsWith("your_") ||
    serviceRoleKey.startsWith("your_")
  ) {
    console.error(
      "Missing valid NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local.",
    );
    process.exit(1);
  }

  const seedPath = path.resolve(process.cwd(), "src/data/locations.json");
  const rawJson = await readFile(seedPath, "utf8");
  const locations = JSON.parse(rawJson) as LocationSeedRow[];

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: existingRows, error: fetchError } = await supabase
    .from("locations")
    .select("name");

  if (fetchError) {
    console.error("Failed to query locations table:", fetchError.message);
    process.exit(1);
  }

  const existingNames = new Set(
    (existingRows ?? []).map((row: { name: string }) => row.name),
  );

  const toInsert = locations
    .filter((loc) => !existingNames.has(loc.name))
    .map((loc) => ({
      ...loc,
      approved: true,
    }));

  if (toInsert.length === 0) {
    console.log(
      `All ${locations.length} seed locations already exist in the locations table.`,
    );
    return;
  }

  const { error: insertError } = await supabase
    .from("locations")
    .insert(toInsert);

  if (insertError) {
    console.error("Failed to insert locations:", insertError.message);
    process.exit(1);
  }

  console.log(
    `Seeded ${toInsert.length} locations (${locations.length - toInsert.length} already existed).`,
  );
}

void main();
