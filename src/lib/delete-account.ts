import "server-only";
import { admin } from "@/lib/supabase/admin";
import { noteFailure } from "@/lib/caught";
import { disconnect } from "@/lib/gmail";
import { disconnectCalendar } from "@/lib/gcal";
import { endSubscription } from "@/lib/billing";
import { revokeApple } from "@/lib/apple-account";
import { cancelGooglePro } from "@/lib/google-store";

// delete an account for good: stop a Pro subscription renewing, stop the agents, revoke gmail and calendar, remove uploaded files, then delete the
// sign-in itself. every table hangs off it with on delete cascade, so the rest goes with it.
// used by the applicant's own "delete my account" and by staff in the operator console.
export async function deleteAccount(uid: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = admin();
  // first, while everything is still there: a deleted account must never be charged again
  try {
    await endSubscription(uid);
    await cancelGooglePro(uid); // Google lets us stop one bought in the Android app
  } catch (e) {
    await noteFailure("payments", e);
    return { ok: false, error: "we couldn't make sure that Pro has stopped renewing, so nothing was deleted. Try again in a few minutes." };
  }
  // Pro bought in the App Store can only be stopped in the iPhone's settings: the app says so before they confirm
  await revokeApple(uid).catch(() => false);
  await db.from("jobs").update({ status: "cancelled", last_error: "account deleted" }).eq("user_id", uid).in("status", ["queued", "running"]);
  await disconnect(uid).catch(() => {});
  await disconnectCalendar(uid).catch(() => {});

  // documents live under <user_id>/<document_id>/<file>; list two levels and remove everything. A listing returns at
  // most 1,000 entries, so each folder is read page by page (review S9): past the first 1,000, files used to stay in
  // storage after the account was gone. If any can't be removed, the account isn't deleted yet: trying again is safe
  const bucket = db.storage.from("documents");
  const listAll = async (prefix: string) => {
    const out: { name: string; id: string | null }[] = [];
    for (let offset = 0; offset < 200_000; offset += 1000) {
      const { data, error } = await bucket.list(prefix, { limit: 1000, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(`couldn't list ${prefix}: ${error.message}`);
      out.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    return out;
  };
  try {
    const paths: string[] = [];
    for (const f of await listAll(uid)) {
      if (f.id) paths.push(`${uid}/${f.name}`); // a file directly in the folder
      else for (const x of await listAll(`${uid}/${f.name}`)) paths.push(`${uid}/${f.name}/${x.name}`);
    }
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await bucket.remove(paths.slice(i, i + 100));
      if (error) throw new Error(`couldn't remove files: ${error.message}`);
    }
  } catch (e) {
    return { ok: false, error: `${e instanceof Error ? e.message : String(e)}. The account is still there: try again to finish deleting it.` };
  }

  // a payment's amount, date and reference stay for the books, no longer tied to anyone. the payment company's own record
  // of it goes: that can name them
  const { error: named } = await db.from("billing_events").update({ raw: null }).eq("user_id", uid);
  if (named) return { ok: false, error: `couldn't clear the payment records: ${named.message}. The account is still there: try again to finish deleting it.` };

  // the deadline emails are a list of addresses, not of accounts, so nothing takes this one off it by itself
  const { data: who } = await db.from("profiles").select("email").eq("id", uid).maybeSingle();
  const { error } = await db.auth.admin.deleteUser(uid);
  if (error) return { ok: false, error: error.message };
  const email = String(who?.email ?? "").trim().toLowerCase();
  if (email) {
    const { error: listed } = await db.from("alert_subscribers").delete().eq("email", email);
    if (listed) await noteFailure("deadline emails", listed.message);
  }
  return { ok: true };
}

// deactivate: the person can't sign in and the agents stop, but nothing is deleted. reactivating undoes both.
// the pause is a ripcord marked as staff's, so reactivating releases only that one, never the user's own pauses.
export const STAFF_HOLD = "staff:deactivated";

export async function setDeactivated(uid: string, off: boolean) {
  const db = admin();
  const { error } = await db.auth.admin.updateUserById(uid, { ban_duration: off ? "876000h" : "none" });
  if (error) throw new Error(error.message);
  if (off) {
    await db.from("ripcords").insert({ user_id: uid, scope_kind: "all", scope_value: STAFF_HOLD });
    await db.from("jobs").update({ status: "cancelled", last_error: "account deactivated by staff" }).eq("user_id", uid).eq("status", "queued");
  } else {
    await db.from("ripcords").update({ active: false, released_at: new Date().toISOString() }).eq("user_id", uid).eq("scope_value", STAFF_HOLD).eq("active", true);
  }
}
