import "server-only";
import { createHash } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { applicationPlatform, hostOfUrl, onOneOf, samePlace } from "@/lib/site-trust";
import { registeredSite } from "@/lib/school-sites";

// what the agents learn about each school, shared across applicants (see 0019_school_knowledge.sql).
// facts about the school only. every fact carries how many separate applicants it held for and when it was
// last seen; agents treat it as a starting hint and still check the live page or inbox.

export type Kind = "apply_url" | "portal" | "field" | "contact" | "waiver" | "prompt" | "route";

export interface Fact {
  kind: Kind;
  key: string;
  value: Record<string, unknown>;
  confirmations: number;
  failures: number;
  contributors: string[];
  last_seen: string;
}

// how long a fact stays usable without being seen again. prompts and apply links change every cycle; contacts
// and how a portal behaves drift more slowly.
const SHELF_DAYS: Record<Kind, number> = { apply_url: 300, prompt: 300, portal: 400, field: 540, contact: 540, waiver: 400, route: 300 };

// how many separate applicants must agree before a fact is acted on without checking first
const TRUST: Record<Kind, number> = { apply_url: 1, prompt: 1, portal: 2, field: 1, contact: 1, waiver: 1, route: 1 };

export const who = (userId: string) => createHash("sha256").update(`ivw-school-memory:${userId}`).digest("hex").slice(0, 16);

export function fresh(f: Pick<Fact, "kind" | "last_seen">, now = Date.now()) {
  return now - Date.parse(f.last_seen) < SHELF_DAYS[f.kind] * 86_400_000;
}

// usable: fresh, held more often than it failed, and confirmed by enough separate applicants
export function trusted(f: Fact, now = Date.now()) {
  return fresh(f, now) && f.confirmations > f.failures && f.contributors.length >= TRUST[f.kind];
}

export const labelKey = (label: string) =>
  label
    .toLowerCase()
    .replace(/\*|\(\s*(required|optional)\s*\)/g, "")
    .replace(/\s+(required|optional)\s*$/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .slice(0, 120);

type Value = Record<string, unknown>;

// a link or an address that came from one applicant (their email, a link they gave) goes to the next one only when it's
// the school's own: on its site, on a system only schools can use, or checked by Ivyward (contributors "seed-…" for the
// school pages read in November, "staff:…"). However many applicants bring anything else, it stays theirs
type Brought = Pick<Fact, "kind" | "key" | "value" | "contributors">;
const CHECKED = /^(seed-|staff:)/;

export function addressIn(f: Pick<Fact, "kind" | "key" | "value">): string | null {
  const mail = (s: string) => (s.includes("@") ? `https://${s.split("@").at(-1)}` : "");
  if (f.kind === "apply_url") return typeof f.value.url === "string" ? f.value.url : "";
  if (f.kind === "contact") return mail(f.key);
  if (f.kind === "waiver") return f.key.startsWith("link:") ? `https://${f.key.slice(5)}` : mail(f.key);
  return null; // nothing in it leads anywhere
}

export async function shareable(schoolId: string, facts: Brought[]): Promise<boolean[]> {
  const needs = facts.some((f) => addressIn(f) !== null && !f.contributors.some((c) => CHECKED.test(c)));
  const site = needs ? ((await admin().from("schools").select("website").eq("id", schoolId).maybeSingle()).data?.website as string | null | undefined) : null;
  const sites = site ? [/^https?:/i.test(site) ? site : `https://${site}`] : [];
  return Promise.all(
    facts.map(async (f) => {
      const url = addressIn(f);
      if (url === null || f.contributors.some((c) => CHECKED.test(c))) return true;
      return !!url && (onOneOf(url, sites) || (f.kind !== "contact" && applicationPlatform(hostOfUrl(url))) || (await registeredSite(url)));
    }),
  );
}
const forOthers = async (schoolId: string, facts: Fact[]) => {
  const ok = await shareable(schoolId, facts);
  return facts.filter((_, i) => ok[i]);
};

// record that a fact held (ok) or didn't. merges the value; a different applicant adds a contributor.
export async function learn(userId: string, schoolId: string | null | undefined, kind: Kind, key: string, value: Value | ((prev: Value) => Value) = {}, ok = true) {
  if (!schoolId || !key) return;
  const db = admin();
  const k = key.slice(0, 300);
  const me = who(userId);
  const { data: row, error } = await db.from("school_knowledge").select("id, value, confirmations, failures, contributors").eq("school_id", schoolId).eq("kind", kind).eq("key", k).maybeSingle();
  if (error) return; // table not there yet
  const now = new Date().toISOString();
  const next = (prev: Value) => (typeof value === "function" ? value(prev) : { ...prev, ...value });
  if (!row) {
    await db.from("school_knowledge").insert({ school_id: schoolId, kind, key: k, value: next({}), confirmations: ok ? 1 : 0, failures: ok ? 0 : 1, contributors: ok ? [me] : [], last_seen: now });
    return;
  }
  const contributors = (row.contributors as string[]) ?? [];
  // another link for the same form, on another site: the one on file stays while it works and is the school's own, and
  // the other is noted beside it. It's replaced only by one that is the school's own, and starts again from there
  const had = (row.value as Value | null)?.url;
  const got = ok && kind === "apply_url" ? next((row.value as Value) ?? {}).url : undefined;
  if (typeof had === "string" && typeof got === "string" && had !== got && !samePlace(had, got)) {
    const [hadOk, gotOk] = await shareable(schoolId, [{ kind, key: k, value: { url: had }, contributors }, { kind, key: k, value: { url: got }, contributors: [me] }]);
    if ((hadOk && row.confirmations > row.failures) || !gotOk) {
      const others = (((row.value as Value).others as { url: string; by: string }[] | undefined) ?? []).filter((o) => !(o.url === got && o.by === me));
      await db.from("school_knowledge").update({ value: { ...(row.value as Value), others: [...others, { url: got, by: me, at: now }].slice(-10) } }).eq("id", row.id);
    } else await db.from("school_knowledge").update({ value: next({}), confirmations: 1, failures: 0, contributors: [me], last_seen: now }).eq("id", row.id);
    return;
  }
  await db
    .from("school_knowledge")
    .update({
      value: ok ? next((row.value as Value) ?? {}) : row.value,
      confirmations: row.confirmations + (ok ? 1 : 0),
      failures: row.failures + (ok ? 0 : 1),
      contributors: ok && !contributors.includes(me) ? [...contributors, me].slice(-50) : contributors,
      last_seen: now,
    })
    .eq("id", row.id);
}

export async function recall(schoolId: string | null | undefined, kinds?: Kind[]): Promise<Fact[]> {
  if (!schoolId) return [];
  let q = admin().from("school_knowledge").select("kind, key, value, confirmations, failures, contributors, last_seen").eq("school_id", schoolId).limit(500);
  if (kinds?.length) q = q.in("kind", kinds);
  const { data, error } = await q;
  if (error) return [];
  return ((data ?? []) as Fact[]).filter((f) => fresh(f));
}

export const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

// --- what each agent asks ---

// every known way into this program's application, best first: the program's own link, then the system the school
// runs for this level (school:master), then an older school-wide one
export async function knownApplyUrls(schoolId: string | null | undefined, programId: string, level: string): Promise<string[]> {
  if (!schoolId) return [];
  const order = [programId, `school:${level}`, "school"];
  const facts = await forOthers(schoolId, (await recall(schoolId, ["apply_url"])).filter((f) => trusted(f) && typeof f.value.url === "string" && order.includes(f.key)));
  return [...new Set(order.flatMap((k) => facts.filter((f) => f.key === k).map((f) => f.value.url as string)))];
}

// the portal won't let automated sign-ups (or cloud browsers) through, by several applicants' experience
export async function portalNeedsChrome(schoolId: string | null | undefined, portalHost: string): Promise<string | null> {
  if (!portalHost) return null;
  const facts = await recall(schoolId, ["portal"]);
  const get = (k: string) => facts.find((f) => f.key === `${portalHost}:${k}`);
  const ok = get("signup_ok");
  for (const bad of ["signup_blocked", "cloud_blocked"]) {
    const f = get(bad);
    if (f && trusted(f) && f.confirmations > (ok?.confirmations ?? 0)) return bad === "signup_blocked" ? "this portal has blocked automated sign-ups for other applicants" : "this portal has blocked cloud browsers for other applicants";
  }
  return null;
}

// of these schools, the ones whose application site turns cloud browsers away (the shortlist says so before anything is
// written for them). host: the site we'd apply on, when it's known
export async function chromeOnly(schools: { id: string; host: string }[]): Promise<Set<string>> {
  const out = new Set<string>();
  const hosts = new Map<string, Set<string>>();
  for (const s of schools) if (s.id && s.host) hosts.set(s.id, (hosts.get(s.id) ?? new Set()).add(s.host));
  if (!hosts.size) return out;
  const { data, error } = await admin().from("school_knowledge").select("school_id, kind, key, value, confirmations, failures, contributors, last_seen").eq("kind", "portal").in("school_id", [...hosts.keys()].slice(0, 200)).or("key.like.%:signup_blocked,key.like.%:cloud_blocked,key.like.%:signup_ok").limit(1000);
  if (error) return out;
  const facts = (data ?? []) as unknown as (Fact & { school_id: string })[];
  for (const [id, hs] of hosts)
    for (const h of hs) {
      const get = (k: string) => facts.find((f) => f.school_id === id && f.key === `${h}:${k}`);
      const ok = get("signup_ok")?.confirmations ?? 0;
      if ([get("signup_blocked"), get("cloud_blocked")].some((f) => f && trusted(f) && f.confirmations > ok)) out.add(id);
    }
  return out;
}

// form labels on this portal and the profile key that filled them in submitted applications
export async function fieldHints(schoolId: string | null | undefined, portalHost: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!portalHost) return out;
  for (const f of await recall(schoolId, ["field"])) {
    if (!f.key.startsWith(`${portalHost}|`) || !trusted(f) || typeof f.value.sheet_key !== "string") continue;
    out.set(f.key.slice(portalHost.length + 1), f.value.sheet_key);
  }
  return out;
}

export async function knownPrompts(schoolId: string | null | undefined, programId: string): Promise<{ title: string; prompt: string; word_limit: number | null; kind: string }[]> {
  return (await recall(schoolId, ["prompt"]))
    .filter((f) => f.key.startsWith(`${programId}|`) && trusted(f))
    .sort((a, b) => b.confirmations - a.confirmations)
    .map((f) => ({ title: String(f.value.title ?? "Essay"), prompt: String(f.value.prompt ?? ""), word_limit: typeof f.value.word_limit === "number" ? f.value.word_limit : null, kind: String(f.value.kind ?? "essay") }))
    .filter((p) => p.prompt);
}

// a short, plain summary for the writing and outreach agents: what has worked at this school before
export async function schoolBrief(schoolId: string | null | undefined): Promise<string> {
  if (!schoolId) return "";
  const facts = await forOthers(schoolId, await recall(schoolId, ["contact", "waiver", "portal"]));
  const { data: pb } = await admin().from("playbooks").select("content, created_at").eq("school_id", schoolId).order("version", { ascending: false }).limit(1).maybeSingle();
  return briefText(facts, (pb?.content as Record<string, unknown> | undefined) ?? null);
}

// what the school's own how-to-apply pages say, gathered for the ~500 schools international students apply to most
// (scripts/apply-seed): where each level's application starts, the system it runs on, and what the pages list.
// kept on the school's playbook as `application`; a hint for the agents, never a substitute for the live form
const DOC_LABEL: Record<string, string> = {
  transcripts: "transcripts",
  degree_certificate: "degree certificate",
  cv: "CV",
  statement_of_purpose: "statement of purpose",
  personal_statement: "personal statement",
  motivation_letter: "motivation letter",
  research_proposal: "research proposal",
  writing_sample: "writing sample",
  portfolio: "portfolio",
  references: "references",
  english_test: "English test",
  gre_gmat: "GRE/GMAT",
  passport: "passport",
  financial_proof: "proof of funds",
  interview: "interview",
  video: "video",
  aps_certificate: "APS certificate",
  uni_assist: "uni-assist check",
};
type LevelWay = { portal?: string | null; platform?: string | null; how_to_apply?: string | null };
export type SchoolApplication = {
  checked?: string;
  master?: LevelWay;
  doctoral?: LevelWay;
  asks_for?: string[];
  references?: number | null;
  fee?: string[];
  fee_waiver_mentioned?: boolean;
  english?: { ielts?: string | null; toefl?: string | null; duolingo?: string | null; pte?: string | null };
  pages?: string[];
  notes?: string[]; // how applications work here when it isn't one link, e.g. France's national Mon Master platform
};

export function applicationText(app: SchoolApplication | null | undefined, level?: string | null): string {
  if (!app) return "";
  const lines: string[] = [];
  const ways = (level === "master" || level === "doctoral" ? [level] : ["master", "doctoral"]) as ("master" | "doctoral")[];
  for (const l of ways) {
    const w = app[l];
    if (!w) continue;
    const who = l === "master" ? "master's" : "doctoral";
    if (w.portal) lines.push(`- ${who} applications start at ${w.portal}${w.platform ? ` (${w.platform})` : ""}`);
    if (w.how_to_apply) lines.push(`- ${who} how-to-apply page: ${w.how_to_apply}`);
  }
  const asks = (app.asks_for ?? []).map((d) => DOC_LABEL[d] ?? d).filter(Boolean);
  const eng = app.english ? Object.entries(app.english).filter(([, v]) => v).map(([k, v]) => `${k.toUpperCase()} ${v}`) : [];
  const bits = [
    asks.length ? `the pages mention ${asks.join(", ")}` : "",
    app.references ? `${app.references} references` : "",
    eng.length ? `English scores named: ${eng.join(", ")}` : "",
    app.fee?.length ? `application fee ${app.fee.join(" or ")}${app.fee_waiver_mentioned ? " (a fee waiver is mentioned)" : ""}` : app.fee_waiver_mentioned ? "a fee waiver is mentioned" : "",
  ].filter(Boolean);
  if (bits.length) lines.push(`- ${bits.join("; ")}`);
  for (const n of app.notes ?? []) lines.push(`- ${n}`);
  return lines.length ? `how to apply here, from the school's own pages${app.checked ? ` (checked ${app.checked})` : ""}; a hint, the live form decides:\n${lines.join("\n")}` : "";
}

export async function applicationBrief(schoolId: string | null | undefined, level?: string | null): Promise<string> {
  if (!schoolId) return "";
  const { data } = await admin().from("playbooks").select("content").eq("school_id", schoolId).order("version", { ascending: false }).limit(1).maybeSingle();
  return applicationText(((data?.content as Record<string, unknown> | undefined)?.application as SchoolApplication | undefined) ?? null, level);
}

export function briefText(facts: Fact[], playbook: Record<string, unknown> | null): string {
  const lines: string[] = [];
  const n = (f: Fact) => `${f.contributors.length} applicant${f.contributors.length === 1 ? "" : "s"}`;
  const contacts = facts.filter((f) => f.kind === "contact").sort((a, b) => Number(b.value.replies ?? 0) - Number(a.value.replies ?? 0));
  for (const c of contacts.slice(0, 6)) {
    const replies = Number(c.value.replies ?? 0);
    const sent = Number(c.value.sent ?? 0);
    if (c.value.bounced) lines.push(`- ${c.key} bounced: don't use it`);
    else if (replies) lines.push(`- ${c.key} (${c.value.office ?? "office"}) replied to ${replies} of ${Math.max(sent, replies)} emails${c.value.reply_hours ? `, usually within ${Math.round(Number(c.value.reply_hours))} hours` : ""}`);
    else if (sent >= 2) lines.push(`- ${c.key} (${c.value.office ?? "office"}): ${sent} emails, no reply yet`);
  }
  for (const w of facts.filter((f) => f.kind === "waiver" && f.confirmations > 0).slice(0, 4)) {
    const granted = Number(w.value.granted ?? 0);
    lines.push(`- fee waiver via ${w.value.how ?? w.key}${granted ? `: granted ${granted} time${granted === 1 ? "" : "s"}` : ""} (${n(w)})${w.value.note ? `. ${w.value.note}` : ""}`);
  }
  for (const p of facts.filter((f) => f.kind === "portal" && trusted(f))) {
    if (p.key.endsWith(":signup_blocked")) lines.push(`- the portal blocked automated sign-ups (${n(p)})`);
    if (p.key.endsWith(":cloud_blocked")) lines.push(`- the portal blocked cloud browsers (${n(p)})`);
  }
  if (playbook) {
    const { application, ...notes } = playbook;
    const s = JSON.stringify(notes);
    if (s.length > 2) lines.push(`- research notes: ${s.slice(0, 900)}`);
    const how = applicationText(application as SchoolApplication | undefined);
    if (how) lines.push(how.replace(/^/gm, "  ").replace(/^ {2}/, "- "));
  }
  return lines.length ? `what earlier Ivyward applicants found at this school (hints: check before relying on them):\n${lines.join("\n")}` : "";
}

// --- what the email side learns ---

const OFFICE: Record<string, string> = { fee_waiver: "admissions", aid_reconsideration: "financial aid", assistantship_inquiry: "graduate school", scholarship_inquiry: "scholarships", other: "admissions" };
// only school offices are shared: never a referee, a professor written to personally, or anything the applicant wrote
export const sharedPurpose = (purpose: string | null | undefined) => !!purpose && purpose in OFFICE;

export async function learnSent(userId: string, schoolId: string | null | undefined, email: string, purpose: string) {
  if (!sharedPurpose(purpose)) return;
  await learn(userId, schoolId, "contact", email.toLowerCase(), (v) => ({ ...v, office: v.office ?? OFFICE[purpose], sent: Number(v.sent ?? 0) + 1 }));
}

export async function learnReply(userId: string, schoolId: string | null | undefined, email: string, hours: number | null) {
  await learn(userId, schoolId, "contact", email.toLowerCase(), (v) => {
    const replies = Number(v.replies ?? 0) + 1;
    const avg = hours == null ? v.reply_hours : v.reply_hours == null ? hours : (Number(v.reply_hours) * (replies - 1) + hours) / replies;
    return { ...v, replies, ...(avg != null ? { reply_hours: Math.round(Number(avg) * 10) / 10 } : {}), bounced: false };
  });
}

export async function learnBounce(userId: string, schoolId: string | null | undefined, email: string) {
  await learn(userId, schoolId, "contact", email.toLowerCase(), (v) => ({ ...v, bounced: true }), true);
}

export async function learnWaiver(userId: string, schoolId: string | null | undefined, key: string, how: string, granted: boolean, note?: string) {
  await learn(userId, schoolId, "waiver", key, (v) => ({ ...v, how, ...(note ? { note: note.slice(0, 200) } : {}), granted: Number(v.granted ?? 0) + (granted ? 1 : 0) }));
}

// a link from a school email, without anything personal in it (query strings and fragments carry tracking ids)
export function bareLink(u: string): string | null {
  try {
    const x = new URL(u);
    const path = x.pathname.split("/").filter((seg) => seg && !/[0-9a-f]{12,}|[A-Za-z0-9_-]{24,}/.test(seg)).join("/");
    return `${x.hostname.replace(/^www\./, "")}/${path}`.slice(0, 200);
  } catch {
    return null;
  }
}

export async function learnPrompts(userId: string, schoolId: string | null | undefined, programId: string, essays: { title: string; prompt: string; word_limit: number | null; kind: string }[]) {
  for (const e of essays.slice(0, 8)) {
    if (!e.prompt || e.prompt.length < 15) continue;
    const id = createHash("sha256").update(e.prompt.toLowerCase().replace(/\s+/g, " ").trim()).digest("hex").slice(0, 12);
    await learn(userId, schoolId, "prompt", `${programId}|${id}`, { title: e.title.slice(0, 120), prompt: e.prompt.slice(0, 2000), word_limit: e.word_limit, kind: e.kind });
  }
}

// the way through a portal: on each page (by its key, the same for every applicant), the button that moved on.
// kept per school, read at the start of a run; the engine tries it when the usual buttons aren't there
export async function knownRoute(schoolId: string | null | undefined): Promise<Record<string, string>> {
  const facts = (await recall(schoolId, ["route"])).filter((f) => trusted(f));
  return Object.fromEntries(facts.map((f) => [f.key, String(f.value.button ?? "")]).filter(([, b]) => b));
}

export async function learnRoute(userId: string, schoolId: string | null | undefined, steps: { page: string; button: string }[] | undefined) {
  for (const s of (steps ?? []).slice(-60)) if (s.page && s.button) await learn(userId, schoolId, "route", s.page, { button: s.button.slice(0, 80) });
}
