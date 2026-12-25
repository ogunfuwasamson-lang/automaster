import "server-only";
import { admin } from "@/lib/supabase/admin";

// the account the App Store's and Google Play's reviewers sign in with (APP_REVIEW_EMAIL). it holds a made-up student,
// and a reviewer presses everything, so nothing of it may reach a real school: its letters are marked as sent and go
// nowhere, and its forms stop before a school's site is opened. the rest of it is the real thing

export const SHOW_NOTE = "This is a test account, so nothing is sent to a real school. To see a form being filled in, open Help, then Watch agents fill in a form";

/** The address, as it's kept. Empty when there isn't one. */
export const showEmail = (): string => (process.env.APP_REVIEW_EMAIL ?? "").trim().toLowerCase();

const known = new Map<string, boolean>(); // an account's address doesn't change under a running server

export async function isShowAccount(userId: string): Promise<boolean> {
  const show = showEmail();
  if (!show) return false;
  const had = known.get(`${show} ${userId}`);
  if (had !== undefined) return had;
  const { data, error } = await admin().from("profiles").select("email").eq("id", userId).maybeSingle();
  // not knowing isn't no: whoever asks is about to send something
  if (error) throw new Error(`couldn't check whose account this is: ${error.message}`);
  const is = String(data?.email ?? "").trim().toLowerCase() === show;
  if (known.size > 5000) known.clear();
  known.set(`${show} ${userId}`, is);
  return is;
}
