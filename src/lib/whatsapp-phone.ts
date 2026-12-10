import "server-only";
import { admin } from "@/lib/supabase/admin";
import { phoneFromWhatsApp } from "@/lib/profile-chapters";
import type { PortalDetails } from "@/lib/portal-fields";

// the number a student links on WhatsApp is their phone on school forms too (founder, 10 dec 2026): saved to the form
// details as they link (from setup or Settings, or signing up on WhatsApp), so no card asks for it and the agents put
// it on forms (lib/fillsheet splits off the dialling code). a phone they gave themselves, or "doesn't apply", stays.
// accounts linked before this: 0048_whatsapp_phone.sql
export async function phoneToForms(userId: string, from: string): Promise<boolean> {
  const db = admin();
  const { data } = await db.from("profiles").select("portal_details").eq("id", userId).maybeSingle();
  if (!data) return false;
  const cur = (data.portal_details ?? {}) as Record<string, unknown>;
  const phone = phoneFromWhatsApp(cur as PortalDetails, from);
  if (!phone) return false;
  const { error } = await db.from("profiles").update({ portal_details: { ...cur, phone } }).eq("id", userId);
  return !error;
}
