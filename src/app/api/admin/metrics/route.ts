import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  getGlobalDailyScanLimit,
  getPerUserDailyScanLimit,
} from "@/lib/abuse";
import { ESTIMATED_COST_PER_SCAN_USD } from "@/lib/helpers";
import { logApiError } from "@/lib/logger";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("errorResponse" in auth) {
    return auth.errorResponse;
  }

  try {
    const fourteenDaysAgo = new Date(
      Date.now() - 14 * 24 * 60 * 60 * 1000,
    ).toISOString();

    const { data, error } = await auth.supabase
      .from("scans")
      .select("created_at")
      .gte("created_at", fourteenDaysAgo)
      .order("created_at", { ascending: false });

    if (error) {
      logApiError({
        route: "/api/admin/metrics",
        status: 500,
        message: error.message,
      });
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const countsByDay = new Map<string, number>();
    for (const row of (data ?? []) as Array<{ created_at: string }>) {
      const day = row.created_at.slice(0, 10);
      countsByDay.set(day, (countsByDay.get(day) ?? 0) + 1);
    }

    const dailyStats = Array.from(countsByDay.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, scans]) => ({
        date,
        scans,
        estimatedCostUsd: Number(
          (scans * ESTIMATED_COST_PER_SCAN_USD).toFixed(4),
        ),
      }));

    const todayKey = new Date().toISOString().slice(0, 10);
    const todayScans = countsByDay.get(todayKey) ?? 0;
    const totalScans = (data ?? []).length;
    const totalEstimatedCostUsd = Number(
      (totalScans * ESTIMATED_COST_PER_SCAN_USD).toFixed(4),
    );

    return NextResponse.json({
      todayScans,
      totalScans,
      estimatedCostPerScanUsd: ESTIMATED_COST_PER_SCAN_USD,
      totalEstimatedCostUsd,
      perUserDailyLimit: getPerUserDailyScanLimit(),
      globalDailyLimit: getGlobalDailyScanLimit(),
      dailyStats,
    });
  } catch (err) {
    logApiError({
      route: "/api/admin/metrics",
      status: 500,
      message: err instanceof Error ? err.message : "Unknown metrics error",
    });
    return NextResponse.json(
      { error: "Failed to load scan metrics." },
      { status: 500 },
    );
  }
}
