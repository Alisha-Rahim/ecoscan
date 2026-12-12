import { NextResponse } from "next/server";
import { z } from "zod";
import { checkUserRateLimit, logAbuseFlag } from "@/lib/abuse";
import { logApiError } from "@/lib/logger";
import { addPoints, getUserPointsBalance } from "@/lib/points";
import { getAuthenticatedUser } from "@/lib/supabase-auth-server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

const RedeemRequestSchema = z.object({
  rewardId: z.string().uuid(),
});

interface RewardRow {
  id: string;
  name: string;
  description: string;
  points_required: number;
}

interface AtomicRedeemRow {
  new_balance: number;
  reward_name: string;
  entry_id: string;
  created_at: string;
}

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to redeem rewards." },
      { status: 401 },
    );
  }

  const rateLimit = checkUserRateLimit(`redeem:${user.id}`);
  if (!rateLimit.allowed) {
    await logAbuseFlag({
      userId: user.id,
      route: "/api/rewards/redeem",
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
      { error: "Invalid request payload." },
      { status: 400 },
    );
  }

  const parsed = RedeemRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please select a valid reward." },
      { status: 400 },
    );
  }

  const { rewardId } = parsed.data;

  try {
    const supabase = createServerSupabaseClient();
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      "redeem_reward",
      {
        p_user_id: user.id,
        p_reward_id: rewardId,
      },
    );

    if (!rpcError && Array.isArray(rpcData) && rpcData[0]) {
      const row = rpcData[0] as AtomicRedeemRow;
      return NextResponse.json({
        ok: true,
        newBalance: row.new_balance,
        rewardName: row.reward_name,
        entry: {
          id: row.entry_id,
          userId: user.id,
          points: -1,
          reason: `Redeemed: ${row.reward_name}`,
          createdAt: row.created_at,
        },
      });
    }

    if (rpcError?.message.includes("REWARD_NOT_FOUND")) {
      return NextResponse.json(
        { error: "That reward is no longer available." },
        { status: 404 },
      );
    }

    if (rpcError?.message.includes("INSUFFICIENT_POINTS:")) {
      const needed = rpcError.message.split("INSUFFICIENT_POINTS:")[1] ?? "";
      return NextResponse.json(
        { error: `You need ${needed.trim()} more points to redeem this reward.` },
        { status: 400 },
      );
    }

    // Fallback when 0007_security_hardening.sql has not been applied yet
    const { data: rewardData, error: rewardError } = await supabase
      .from("rewards")
      .select("id, name, description, points_required")
      .eq("id", rewardId)
      .maybeSingle();

    if (rewardError) {
      return NextResponse.json(
        { error: "Could not load reward details. Please try again." },
        { status: 500 },
      );
    }

    if (!rewardData) {
      return NextResponse.json(
        { error: "That reward is no longer available." },
        { status: 404 },
      );
    }

    const reward = rewardData as RewardRow;
    const currentBalance = await getUserPointsBalance(user.id);

    if (currentBalance < reward.points_required) {
      const needed = reward.points_required - currentBalance;
      return NextResponse.json(
        {
          error: `You need ${needed} more points to redeem ${reward.name}.`,
        },
        { status: 400 },
      );
    }

    const entry = await addPoints(
      user.id,
      -reward.points_required,
      `Redeemed: ${reward.name}`,
    );

    const newBalance = currentBalance - reward.points_required;

    return NextResponse.json({
      ok: true,
      newBalance,
      rewardName: reward.name,
      entry,
    });
  } catch (err) {
    logApiError({
      route: "/api/rewards/redeem",
      status: 500,
      message: err instanceof Error ? err.message : "Unknown redeem error",
      userId: user.id,
    });
    return NextResponse.json(
      { error: "Could not redeem reward right now. Please try again." },
      { status: 500 },
    );
  }
}
