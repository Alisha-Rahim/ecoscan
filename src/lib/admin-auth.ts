import "server-only";

import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

export async function requireAdmin(request: Request) {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail) {
    return {
      errorResponse: NextResponse.json(
        { error: "ADMIN_EMAIL is not configured on the server." },
        { status: 500 },
      ),
    };
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length).trim()
    : "";

  if (!token) {
    return {
      errorResponse: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      ),
    };
  }

  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user?.email) {
    return {
      errorResponse: NextResponse.json(
        { error: "Invalid or expired session." },
        { status: 401 },
      ),
    };
  }

  if (data.user.email.toLowerCase() !== adminEmail) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden: admin email required." },
        { status: 403 },
      ),
    };
  }

  return { supabase };
}
