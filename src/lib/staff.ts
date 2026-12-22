import "server-only";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";

// the one check in front of every staff route (api/admin). signed out: 401. signed in but not staff: 404, so the console
// doesn't say it exists. a route that needs it can't get the check slightly wrong:
//   const staff = await requireStaff();
//   if (staff instanceof NextResponse) return staff;
export type Staff = NonNullable<Awaited<ReturnType<typeof requireUser>>> & { me: { email: string | null; full_name: string | null } };

export async function requireStaff(): Promise<Staff | NextResponse> {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: me } = await admin().from("profiles").select("is_admin, email, full_name").eq("id", auth.user.id).maybeSingle();
  if (me?.is_admin !== true) return NextResponse.json({ error: "not found" }, { status: 404 });
  return { ...auth, me: { email: (me.email as string | null) ?? null, full_name: (me.full_name as string | null) ?? null } };
}
