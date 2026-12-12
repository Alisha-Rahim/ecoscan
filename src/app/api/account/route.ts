import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/supabase-auth-server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

export async function DELETE() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in to delete your account." },
      { status: 401 },
    );
  }

  try {
    const supabase = createServerSupabaseClient();

    // Remove user-owned rows before deleting the auth user
    await supabase.from("corrections").delete().eq("user_id", user.id);
    await supabase.from("abuse_flags").delete().eq("user_id", user.id);
    await supabase.from("points_ledger").delete().eq("user_id", user.id);
    await supabase.from("scans").delete().eq("user_id", user.id);
    await supabase.from("profiles").delete().eq("id", user.id);

    const { error: deleteUserError } = await supabase.auth.admin.deleteUser(
      user.id,
    );

    if (deleteUserError) {
      return NextResponse.json(
        { error: "Could not delete your account right now. Please try again." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Something went wrong while deleting your account." },
      { status: 500 },
    );
  }
}
