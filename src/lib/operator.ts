import "server-only";
import { admin } from "@/lib/supabase/admin";

// where the operator's own emails go (alerts, the learning report, the mail check): ADMIN_ALERT_EMAIL, or the first
// staff account's address when it isn't set. no address is written in the code
let known: { email: string | null; at: number } | null = null;
export async function operatorEmail(): Promise<string | null> {
  const set = process.env.ADMIN_ALERT_EMAIL?.trim();
  if (set) return set;
  if (known && Date.now() - known.at < 10 * 60_000) return known.email;
  const { data } = await admin().from("profiles").select("email").eq("is_admin", true).order("created_at").limit(1);
  const email = (data?.[0]?.email as string | undefined) ?? null;
  if (email) known = { email, at: Date.now() };
  return email;
}
