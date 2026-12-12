import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

export async function GET() {
  try {
    const supabase = createServerSupabaseClient();
    const { error } = await supabase
      .from("locations")
      .select("id", { count: "exact", head: true });

    if (error) {
      return NextResponse.json(
        { ok: false, database: "error", error: error.message },
        { status: 503 },
      );
    }

    return NextResponse.json({ ok: true, database: "connected" });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Database connection failed";
    return NextResponse.json(
      { ok: false, database: "error", error: message },
      { status: 503 },
    );
  }
}
