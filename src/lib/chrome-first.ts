import "server-only";
import { admin } from "@/lib/supabase/admin";
import { appStoreUrl, ownDeviceAsk } from "@/lib/app-store";
import { ownBrowser } from "@/lib/phone";
import { notify } from "@/lib/notify";
import { host as hostOf, portalNeedsChrome } from "@/lib/school-memory";

// does this school's application site refuse cloud browsers, by earlier applicants' experience?
async function refusesCloud(applicationId: string): Promise<{ school: string } | null> {
  const { data } = await admin().from("applications").select("portal_url, programs(url, school_id, schools(name))").eq("id", applicationId).maybeSingle();
  const p = data?.programs as unknown as { url: string | null; school_id: string; schools: { name: string } } | null;
  const at = hostOf(data?.portal_url ?? p?.url ?? "");
  return p && at && (await portalNeedsChrome(p.school_id, at).catch(() => null)) ? { school: p.schools.name } : null;
}

// asked as the agents start on a school whose site only lets the applicant's own browser in: it used to come up after
// the essays were written and signed
export async function askForChromeFirst(userId: string, applicationId: string) {
  if (await ownBrowser(userId)) return; // the phone app or Chrome: either gets the form through
  const at = await refusesCloud(applicationId);
  if (!at) return;
  await notify({
    userId,
    key: "chrome:connect",
    kind: "setup",
    urgent: true,
    title: `${at.school} only takes applications from your own ${appStoreUrl() ? "device" : "browser"}`,
    body: appStoreUrl()
      ? `Your agents can write everything, but ${at.school}'s application site turns cloud browsers away. Get the free Ivyward app, and they fill in its form on your phone when you've signed.`
      : `Your agents can write everything, but ${at.school}'s application site turns cloud browsers away. Add the free Ivyward extension to Chrome on a computer (about two minutes) and they fill in its form there when you've signed.`,
    href: ownDeviceAsk(at.school).href,
    actionLabel: ownDeviceAsk(at.school).action,
  });
}
