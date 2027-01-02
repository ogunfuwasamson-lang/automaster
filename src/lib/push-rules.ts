import { localHour } from "@/lib/activity";
import { decidesIn } from "@/lib/decision-words";

// which of our notices go to someone's phone, how they're worded there, and when they wait for the morning. pure, so
// every rule is tested (tests/push.test.ts)

export type PushKind = "yours" | "sent" | "replies" | "matches" | "deadlines" | "money" | "news";
export type PushPrefs = { kinds: Record<PushKind, boolean>; quiet: [number, number] | null };

// everything about their own applications is on. news is off until they ask for it (App Store rule 4.5.4)
export function pushPrefs(raw: unknown): PushPrefs {
  const p = (raw ?? {}) as { kinds?: Record<string, unknown>; quiet?: unknown };
  const kinds: Record<PushKind, boolean> = { yours: true, sent: true, replies: true, matches: true, deadlines: true, money: true, news: false };
  for (const k of Object.keys(kinds) as PushKind[]) if (typeof p.kinds?.[k] === "boolean") kinds[k] = p.kinds[k] as boolean;
  const hour = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 23;
  const q = p.quiet;
  return { kinds, quiet: q === null ? null : Array.isArray(q) && hour(q[0]) && hour(q[1]) && q[0] !== q[1] ? [q[0], q[1]] : [22, 7] };
}

export type Notice = { id: string; user_id: string; kind: string; title: string; body: string | null; href: string | null; dedupe_key: string; urgent: boolean; created_at: string };

const KINDS: [RegExp, PushKind | null][] = [
  // about paying, or asking them to: never a phone alert (App Store rule 4.5.4: no promotions unless they opted in)
  [/^(paynudge|payreq|pack|unlock|creator|referral|group):/, null],
  [/^(payment|credits|refund):/, "money"],
  [/^(submitted|form-mail|status):/, "sent"],
  [/^(followup-help|send|draft):/, "yours"],
  [/^(reply|decide|answer|admission-letter|decision|interview|sponsor-reply|waiver|followup|followup-done):/, "replies"],
  [/^(shortlist|shortlist-ready|funding-recheck|fare|fare-drop|city-week|sponsor-ideas|trip-options):/, "matches"],
  [/^(deadline|remind|signed-due|review-due|redate):/, "deadlines"],
  [/^weekly:/, "sent"],
];
export function kindOf(n: Pick<Notice, "dedupe_key" | "kind">): PushKind | null {
  const hit = KINDS.find(([re]) => re.test(`${n.dedupe_key}:`));
  return hit ? hit[1] : n.kind === "reminder" ? "deadlines" : n.kind === "shortlist" ? "matches" : n.kind === "followup" ? "replies" : "yours";
}

export const quietNow = (p: PushPrefs, timezone: string | null, now: Date): boolean => {
  if (!p.quiet) return false;
  const [from, to] = p.quiet;
  const h = localHour(timezone ?? "Africa/Lagos", now);
  return from < to ? h >= from && h < to : h >= from || h < to;
};

export type Alert = { title: string; body: string; href: string; ids: string[]; kind: PushKind; urgent: boolean; thread: string; category: string; collapse: string };
const APP = /^\/applications\/([0-9a-f-]{36})/;

// what one person gets now: one alert each for up to two things, one alert for a crowd
export function alertsFor(notices: Notice[], p: PushPrefs): { send: Alert[]; drop: string[] } {
  const drop: string[] = [];
  const rows: { n: Notice; kind: PushKind }[] = [];
  for (const n of notices) {
    const kind = kindOf(n);
    if (!kind || !p.kinds[kind]) drop.push(n.id);
    else rows.push({ n, kind });
  }
  if (rows.length <= 2)
    return {
      drop,
      send: rows.map(({ n, kind }) => {
        const app = APP.exec(n.href ?? "")?.[1];
        return { title: clip(n.title, 90), body: clip(n.body ?? "", 180), href: n.href ?? "/dashboard", ids: [n.id], kind, urgent: n.urgent, thread: app ?? kind, category: categoryOf(n), collapse: n.dedupe_key.slice(0, 60) };
      }),
    };
  const urgent = rows.filter((r) => r.n.urgent);
  const first = (urgent[0] ?? rows[0]).n;
  return { drop, send: [{ title: `${rows.length} updates from your agents`, body: clip([first, ...rows.map((r) => r.n).filter((n) => n !== first)].slice(0, 3).map((n) => n.title).join(". "), 180), href: "/dashboard", ids: rows.map((r) => r.n.id), kind: "yours", urgent: urgent.length > 0, thread: "updates", category: "OPEN", collapse: "updates" }] };
}

// the buttons under an alert. the app defines each set. anything that signs or sends opens the app and asks for Face ID;
// FORM takes a yes or a no there and then, because the alert names the site the form is on
export function categoryOf(n: Pick<Notice, "dedupe_key" | "href">): string {
  if (/^(sign|review-due|review-waiting):/.test(n.dedupe_key)) return "SIGN";
  if (/^(answer|questions|run|phone|essay-questions|essay-more):/.test(n.dedupe_key)) return "ANSWER";
  if (/^(draft|send):/.test(n.dedupe_key)) return "DRAFT";
  if (/^followup:/.test(n.dedupe_key) && decidesIn(n.href)) return "FORM";
  return "OPEN";
}

function clip(s: string, n: number): string {
  const t = s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  return t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, "")}…`;
}
