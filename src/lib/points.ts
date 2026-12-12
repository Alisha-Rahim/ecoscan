import "server-only";

import { createServerSupabaseClient } from "@/lib/supabase-server";
import type { PointsEntry } from "@/types";

interface PointsLedgerRow {
  id: string;
  user_id: string;
  points: number;
  reason: string;
  created_at: string;
}

/**
 * Server-only helper that appends an entry to `points_ledger` using the service role key.
 * Balance is never stored directly; it is always derived from ledger entries.
 */
export async function addPoints(
  userId: string,
  points: number,
  reason: string,
  scanId?: string | null,
  locationId?: string | null,
): Promise<PointsEntry> {
  if (!userId.trim()) {
    throw new Error("userId is required.");
  }
  if (!Number.isInteger(points)) {
    throw new Error("points must be an integer.");
  }
  if (!reason.trim()) {
    throw new Error("reason is required.");
  }

  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("points_ledger")
    .insert({
      user_id: userId,
      points,
      reason: reason.trim(),
      scan_id: scanId ?? null,
      location_id: locationId ?? null,
    })
    .select("id, user_id, points, reason, created_at")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to insert points ledger entry.");
  }

  const row = data as PointsLedgerRow;
  return {
    id: row.id,
    userId: row.user_id,
    points: row.points,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

/**
 * Returns a user's points balance computed as the sum of their `points_ledger` entries.
 */
export async function getUserPointsBalance(userId: string): Promise<number> {
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase.rpc("get_user_points_balance", {
    p_user_id: userId,
  });

  if (!error && typeof data === "number") {
    return data;
  }

  // Fallback 1: query the computed view
  const { data: viewRow, error: viewError } = await supabase
    .from("user_points_balance")
    .select("balance")
    .eq("user_id", userId)
    .maybeSingle();

  if (!viewError) {
    return typeof viewRow?.balance === "number" ? viewRow.balance : 0;
  }

  // Fallback 2: sum directly from points_ledger if 0005_points_balance.sql hasn't been run yet
  const { data: ledgerRows, error: ledgerError } = await supabase
    .from("points_ledger")
    .select("points")
    .eq("user_id", userId);

  if (ledgerError) {
    throw new Error(ledgerError.message);
  }

  return ((ledgerRows ?? []) as Array<{ points: number }>).reduce(
    (sum, row) => sum + row.points,
    0,
  );
}
