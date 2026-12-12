import { NextResponse } from "next/server";
import { checkUserRateLimit, logAbuseFlag } from "@/lib/abuse";
import { getMaterialRulesMap } from "@/lib/material-rules";
import { getAuthenticatedUser } from "@/lib/supabase-auth-server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { CorrectionRequestSchema } from "@/types";

export async function POST(request: Request) {
  const user = await getAuthenticatedUser();
  const rateKey =
    user?.id ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "anonymous";

  const rateLimit = checkUserRateLimit(`corrections:${rateKey}`);
  if (!rateLimit.allowed) {
    await logAbuseFlag({
      userId: user?.id ?? null,
      route: "/api/corrections",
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

  const parsed = CorrectionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid correction payload.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const { originalCategory, correctedCategory, scanId } = parsed.data;
  const rulesMap = await getMaterialRulesMap();
  const rule = rulesMap[correctedCategory];

  try {
    const supabase = createServerSupabaseClient();

    if (scanId && user) {
      const { data: scanRow } = await supabase
        .from("scans")
        .select("user_id")
        .eq("id", scanId)
        .maybeSingle();

      if (scanRow && scanRow.user_id !== user.id) {
        return NextResponse.json(
          { error: "You cannot submit corrections for another user's scan." },
          { status: 403 },
        );
      }
    }

    const { error } = await supabase.from("corrections").insert({
      scan_id: scanId ?? null,
      user_id: user?.id ?? null,
      original_category: originalCategory,
      corrected_category: correctedCategory,
    });

    if (error) {
      return NextResponse.json({
        rule,
        saved: false,
        warning: "Verdict updated, but could not save correction.",
      });
    }

    return NextResponse.json({ rule, saved: true });
  } catch {
    return NextResponse.json({
      rule,
      saved: false,
      warning: "Verdict updated, but could not save correction.",
    });
  }
}
