import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/PageSkeleton";
import {
  RewardsView,
  type BadgeStatus,
  type RewardCatalogItem,
} from "@/components/RewardsView";
import { getUserPointsBalance } from "@/lib/points";
import { getAuthenticatedUser } from "@/lib/supabase-auth-server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

interface LedgerRow {
  id: string;
  points: number;
  reason: string;
  location_id: string | null;
  created_at: string;
}

interface RewardRow {
  id: string;
  name: string;
  description: string;
  points_required: number;
}

function hasConsecutiveStreak(isoTimestamps: string[], targetDays: number): boolean {
  if (isoTimestamps.length === 0) {
    return false;
  }

  const dayKeys = Array.from(
    new Set(isoTimestamps.map((ts) => ts.slice(0, 10))),
  ).sort();

  let currentStreak = 1;
  for (let i = 1; i < dayKeys.length; i++) {
    const prev = new Date(`${dayKeys[i - 1]}T00:00:00Z`).getTime();
    const curr = new Date(`${dayKeys[i]}T00:00:00Z`).getTime();
    if (curr - prev === 86_400_000) {
      currentStreak += 1;
      if (currentStreak >= targetDays) {
        return true;
      }
    } else {
      currentStreak = 1;
    }
  }

  return currentStreak >= targetDays;
}

async function RewardsContent() {
  await connection();
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  let balance = 0;
  let entries: Array<{
    id: string;
    points: number;
    reason: string;
    createdAt: string;
  }> = [];
  let rewards: RewardCatalogItem[] = [];
  let scanCount = 0;
  let checkinCount = 0;
  let hasSevenDayStreak = false;
  let loadError: string | null = null;

  try {
    const supabase = createServerSupabaseClient();
    const [
      computedBalance,
      ledgerResponse,
      rewardsResponse,
      scansCountResponse,
      checkinsCountResponse,
    ] = await Promise.all([
      getUserPointsBalance(user.id),
      supabase
        .from("points_ledger")
        .select("id, points, reason, location_id, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("rewards")
        .select("id, name, description, points_required")
        .order("points_required", { ascending: true }),
      supabase
        .from("scans")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
      supabase
        .from("points_ledger")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .not("location_id", "is", null),
    ]);

    balance = computedBalance;

    const ledgerRows = (ledgerResponse.data ?? []) as LedgerRow[];
    entries = ledgerRows.slice(0, 20).map((row) => ({
      id: row.id,
      points: row.points,
      reason: row.reason,
      createdAt: row.created_at,
    }));

    rewards = ((rewardsResponse.data ?? []) as RewardRow[]).map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      pointsRequired: row.points_required,
    }));

    scanCount = scansCountResponse.count ?? 0;
    checkinCount = checkinsCountResponse.count ?? 0;
    hasSevenDayStreak = hasConsecutiveStreak(
      ledgerRows
        .filter((row) => row.points > 0)
        .map((row) => row.created_at),
      7,
    );
  } catch {
    loadError = "Unable to load your rewards data right now.";
  }

  const badges: BadgeStatus[] = [
    {
      id: "first-scan",
      label: "First Scan",
      description: "Complete your first waste scan.",
      unlocked: scanCount >= 1,
    },
    {
      id: "ten-scans",
      label: "10 Scans",
      description: "Complete 10 waste scans.",
      unlocked: scanCount >= 10,
    },
    {
      id: "first-checkin",
      label: "First Check-in",
      description: "Check in at a disposal location.",
      unlocked: checkinCount >= 1,
    },
    {
      id: "seven-day-streak",
      label: "7 Day Streak",
      description: "Earn points 7 days in a row.",
      unlocked: hasSevenDayStreak,
    },
  ];

  return (
    <RewardsView
      initialBalance={balance}
      initialEntries={entries}
      rewards={rewards}
      badges={badges}
      loadError={loadError}
    />
  );
}

export default function RewardsPage() {
  return (
    <Suspense fallback={<PageSkeleton title="Rewards" />}>
      <RewardsContent />
    </Suspense>
  );
}
