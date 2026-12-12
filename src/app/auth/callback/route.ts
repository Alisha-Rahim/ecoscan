import { NextResponse } from "next/server";
import { createServerAuthClient } from "@/lib/supabase-auth-server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "/";
  const safeNext =
    nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";

  if (code) {
    try {
      const supabase = await createServerAuthClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${origin}${safeNext}`);
      }
    } catch {
      // Fall through to login redirect with error indicator
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
