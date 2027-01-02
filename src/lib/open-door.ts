import { accountUrls, ACCOUNT, platformOf, type Platform } from "@/lib/portal-platforms";
import { ACCEPT, type Verdict } from "@/lib/portal-check";
import { hostOfUrl } from "@/lib/site-trust";

// the account on a school's own site, made by the applicant while their essays are being written (plan for the agents,
// step 3). schools' sites refuse our computers at the sign-up page, and the codes they email don't reach us. a person makes
// the account in two minutes, and the agents sign in with it. pure

export type DoorState = {
  portal?: { url?: string; ok?: boolean; verdict?: string; platform?: string | null; join?: boolean } | null;
  signedIn?: boolean;
  accountAt?: number; // when the account was made, by the agents or by them
  accountBy?: "them";
  formPages?: string[];
};
export type Door = { host: string; site: string; url: string; confirm: "code" | "link" | null };

// systems with no account of their own to make: a form sent in one go, a timed interview
const NONE: Platform[] = ["studyinfo", "kira"];
// one account there serves every school, so it's called by the system's own name
const SHARED: Partial<Record<Platform, string>> = { ucas: "UCAS", common_app: "Common App", studielink: "Studielink", uni_assist: "uni-assist", ouac: "OUAC", universityadmissions: "universityadmissions.se", etudes_en_france: "Études en France" };
const CAS = /(^|\.)([a-z]+)cas(\d{4})?\.(liaisoncas\.com|cas\.myliaison\.com)$/i;

// whose account it is, in words: the school's, or the system's that many schools share
export function siteName(url: string, school: string, platform?: string | null): string {
  const host = hostOfUrl(url);
  const cas = host.match(CAS)?.[2];
  if (cas) return `${{ grad: "Grad", business: "Business", engineering: "Engineering", architecture: "Arch" }[cas.toLowerCase()] ?? cas.charAt(0).toUpperCase() + cas.slice(1)}CAS`;
  return SHARED[(platform ?? systemOf(url)) as Platform] ?? school;
}

// which system a form is on. a college's page on commonapp.org leads to the same account as the form itself
const systemOf = (url: string): Platform | null => platformOf(url) ?? (/(^|\.)commonapp\.org$/i.test(hostOfUrl(url)) ? "common_app" : null);

export const madeIt = (st: DoorState | null | undefined) => !!(st?.accountAt || st?.signedIn || st?.formPages?.length);

// the door to open, when the form is found, takes accounts, and has none of theirs yet
export function doorOf(a: { status: string; closed?: boolean; award?: boolean; school: string; st: DoorState | null | undefined }): Door | null {
  const p = a.st?.portal;
  if (!["preparing", "ready_for_review", "packet_approved"].includes(a.status) || a.closed || a.award) return null;
  if (!p?.ok || !p.url || !p.join || madeIt(a.st)) return null;
  const platform = (p.platform ?? systemOf(p.url)) as Platform | null;
  if (platform && NONE.includes(platform)) return null;
  const host = hostOfUrl(p.url);
  if (!host) return null;
  const confirm = platform ? ACCOUNT[platform]?.confirm : undefined;
  return { host, site: siteName(p.url, a.school, platform), url: accountUrls(p.url, "", platform)?.create ?? p.url, confirm: confirm === "code" || confirm === "pin" ? "code" : confirm === "link" ? "link" : null };
}

// can a new applicant make an account on this page? a sign-in box alone isn't enough: it may be the one for the school's
// own students (cbs.dk/en/user/login)
const JOIN = /\b(create (an |your |a new )?account|register(?! of)|sign ?up|new (user|applicant)s?|first[- ]time (user|applicant)s?|create (a )?(login|profile)|créer (un )?compte|inscription|registrieren|konto erstellen|crear (una )?cuenta|criar conta)\b/i;
export function joins(url: string, text: string | null, verdict: Verdict): boolean {
  if (!ACCEPT.has(verdict) && verdict !== "unknown") return false;
  const platform = platformOf(url, text ?? "") ?? systemOf(url);
  if (platform && !NONE.includes(platform)) return true;
  if (verdict === "signup") return true;
  return !!text && JOIN.test(text);
}

// what to do about the message most systems send, in one line
export const CONFIRM: Record<"code" | "link", string> = {
  code: "They email you a code or a PIN. Type it on their page.",
  link: "They email you a link. Open it, or the account isn't finished.",
};
