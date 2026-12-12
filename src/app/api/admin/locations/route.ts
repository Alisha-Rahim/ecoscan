import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";

const AdminActionSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
});

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("errorResponse" in auth) {
    return auth.errorResponse;
  }

  const { data, error } = await auth.supabase
    .from("locations")
    .select(
      "id, name, type, latitude, longitude, accepted_categories, opening_hours, last_verified, address, note",
    )
    .eq("approved", false)
    .order("last_verified", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ pending: data ?? [] });
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin(request);
  if ("errorResponse" in auth) {
    return auth.errorResponse;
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

  const parsed = AdminActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid action payload." },
      { status: 400 },
    );
  }

  const { id, action } = parsed.data;

  if (action === "approve") {
    const { error } = await auth.supabase
      .from("locations")
      .update({
        approved: true,
        last_verified: new Date().toISOString(),
      })
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  } else {
    const { error } = await auth.supabase
      .from("locations")
      .delete()
      .eq("id", id)
      .eq("approved", false);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}
