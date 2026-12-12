import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ProfileView, type ScanHistoryEntry } from "@/components/ProfileView";
import { CATEGORY_AVERAGE_WEIGHT_KG } from "@/lib/helpers";
import { getUserPointsBalance } from "@/lib/points";
import { getAuthenticatedUser } from "@/lib/supabase-auth-server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import {
  WASTE_CATEGORIES,
  WasteCategorySchema,
  type WasteCategory,
} from "@/types";

interface ScanRow {
  id: string;
  created_at: string;
  result_json: {
    items?: Array<{
      name?: string;
      category?: string;
    }>;
  } | null;
}

async function ProfileContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    user.email?.split("@")[0] ||
    "EcoScan User";
  let totalPoints = 0;
  let scanHistory: ScanHistoryEntry[] = [];

  const categoryCounts = Object.fromEntries(
    WASTE_CATEGORIES.map((category) => [category, 0]),
  ) as Record<WasteCategory, number>;
  let totalItemsSorted = 0;
  let estimatedKgDiverted = 0;
  let loadError: string | null = null;

  try {
    const supabase = createServerSupabaseClient();
    const [profileResponse, balance, scansResponse] = await Promise.all([
      supabase
        .from("profiles")
        .select("display_name")
        .eq("id", user.id)
        .maybeSingle(),
      getUserPointsBalance(user.id),
      supabase
        .from("scans")
        .select("id, result_json, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    if (profileResponse.data?.display_name) {
      displayName = profileResponse.data.display_name;
    }

    totalPoints = balance;

    const rows = (scansResponse.data ?? []) as ScanRow[];
    scanHistory = rows.map((row) => {
      const validItems: Array<{ name: string; category: WasteCategory }> = [];

      for (const rawItem of row.result_json?.items ?? []) {
        const parsedCategory = WasteCategorySchema.safeParse(rawItem.category);
        if (!parsedCategory.success) {
          continue;
        }
        const category = parsedCategory.data;
        categoryCounts[category] += 1;
        totalItemsSorted += 1;
        estimatedKgDiverted += CATEGORY_AVERAGE_WEIGHT_KG[category];

        validItems.push({
          name: rawItem.name?.trim() || "Waste item",
          category,
        });
      }

      return {
        id: row.id,
        createdAt: row.created_at,
        items: validItems,
      };
    });
  } catch {
    loadError = "Unable to load your full profile data right now.";
  }

  return (
    <ProfileView
      email={user.email ?? ""}
      displayName={displayName}
      totalPoints={totalPoints}
      totalItemsSorted={totalItemsSorted}
      estimatedKgDiverted={Math.round(estimatedKgDiverted * 100) / 100}
      categoryCounts={categoryCounts}
      scanHistory={scanHistory}
      loadError={loadError}
    />
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton title="Profile" />}>
      <ProfileContent />
    </Suspense>
  );
}
