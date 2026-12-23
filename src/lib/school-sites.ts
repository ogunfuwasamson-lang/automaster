import "server-only";
import { admin } from "@/lib/supabase/admin";
import { hostOfUrl, hostRoot, onOneOf, openHosting } from "@/lib/site-trust";

// whose sites these are, from what's on file (the rules themselves are in lib/site-trust)

// the school's own sites for one application: its application form, the programme's page and its website
export async function schoolSites(userId: string, applicationId: string | null): Promise<string[]> {
  if (!applicationId) return [];
  const { data } = await admin().from("applications").select("portal_url, programs(url, schools(website))").eq("id", applicationId).eq("user_id", userId).maybeSingle();
  const p = data?.programs as unknown as { url: string | null; schools: { website: string | null } | null } | null;
  return [data?.portal_url as string | null, p?.url, p?.schools?.website].filter((u): u is string => !!u).map((u) => (/^https?:/i.test(u) ? u : `https://${u}`));
}

const seen = new Map<string, boolean>();
// a site the application may lead to: this school's own, or one belonging to a university on the official registers
// (hed_institutions) or in Ivyward's own list of schools
export async function isSchoolSite(userId: string, applicationId: string, url: string): Promise<boolean> {
  const host = hostOfUrl(url);
  if (!host) return false;
  return onOneOf(url, await schoolSites(userId, applicationId)) || registeredSite(url);
}

// a university's own site, by the official registers or Ivyward's own list
export async function registeredSite(url: string): Promise<boolean> {
  const host = hostOfUrl(url);
  if (!host) return false;
  const root = hostRoot(host);
  // letters, digits, dots and dashes only: it goes into a search pattern
  if (openHosting(host) || !/^[a-z0-9.-]+$/.test(root)) return false;
  const known = seen.get(root);
  if (known !== undefined) return known;
  const db = admin();
  const [reg, own] = await Promise.all([
    db.from("hed_institutions").select("id").eq("domain", root).limit(1),
    db.from("schools").select("website").ilike("website", `%${root}%`).limit(20),
  ]);
  if (reg.error || own.error) return false;
  const ok = !!reg.data?.length || (own.data ?? []).some((s) => onOneOf(url, [/^https?:/i.test(s.website as string) ? (s.website as string) : `https://${s.website}`]));
  seen.set(root, ok);
  return ok;
}
