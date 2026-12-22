import "server-only";
import { admin } from "@/lib/supabase/admin";

// the applicant has connected Chrome at some point (the extension can pick work up whenever Chrome is open)
export async function extensionPaired(userId: string): Promise<boolean> {
  const { count } = await admin().from("runner_tokens").select("id", { count: "exact", head: true }).eq("user_id", userId).is("revoked_at", null);
  return (count ?? 0) > 0;
}
