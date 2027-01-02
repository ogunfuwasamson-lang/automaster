"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Clock, LoaderCircle, Mail, Search, Send, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import type { Look } from "@/lib/app/looks";
import { ART, cutOf } from "@/lib/look-art";
import { shortDay } from "@/lib/home-screen";
import { openAsk } from "@/lib/school-ask";
import { useMounted } from "@/components/use-mounted";
import { Band, skyPill } from "@/components/ui/band";
import { Button, buttonClass } from "@/components/ui/button";
import { chipClass, Tag } from "@/components/ui/chip";
import { Input, Textarea } from "@/components/ui/field";
import { h2Class } from "@/components/ui/page";
import { Crest, softClass } from "@/components/ui/soft";

export interface InboxMsg {
  id: string;
  threadId: string;
  direction: "in" | "out";
  subject: string | null;
  body: string;
  summary: string | null;
  status: string;
  to_email: string | null;
  from_email: string | null;
  from_name: string | null;
  purpose: string | null;
  action_needed: string | null;
  due_date: string | null;
  read_at: string | null | undefined; // undefined before the inbox migration: treat as read
  send_after: string | null;
  sent_at: string | null;
  created_at: string;
  last_error: string | null;
}
export interface InboxThread {
  id: string;
  threadIds: string[]; // every email thread with this school, merged into one conversation
  replyThreadId: string; // replies continue the most recent one
  subject: string | null;
  applicationId: string | null;
  school: string;
  look: Look | null; // its landmark and colour; null for a person, or a school that isn't on their list
  contactEmail: string | null;
  messages: InboxMsg[];
}

export interface SchoolDetail {
  program: string;
  followups: { title: string; kind: string; status: string; at: string | null }[];
  timeline: { at: string; text: string }[];
}

// what an email is about. tone: how the tag is coloured
const KIND: Record<string, [string, "go" | "signal" | "plain"]> = {
  decision_admit: ["They said yes", "go"],
  decision_reject: ["Their decision", "plain"],
  decision_waitlist: ["Waiting list", "signal"],
  interview_invite: ["Interview", "signal"],
  document_request: ["They need a document", "signal"],
  action_required: ["To do", "signal"],
  aid_offer: ["Funding offer", "go"],
  fee_waiver_reply: ["Fee waiver", "go"],
  account_or_verification: ["Your account", "plain"],
  submission_receipt: ["Received", "go"],
  info_or_marketing: ["News", "plain"],
  fee_waiver: ["Fee waiver", "plain"],
  aid_reconsideration: ["Asking for more aid", "plain"],
  assistantship_inquiry: ["Assistantship", "plain"],
  scholarship_inquiry: ["Scholarship", "plain"],
  supervisor_intro: ["Supervisor", "plain"],
};

const at = (m: InboxMsg) => m.sent_at ?? m.created_at;
const unread = (m: InboxMsg) => m.direction === "in" && m.read_at === null;
const waiting = (m: InboxMsg) => ["draft", "pending_approval", "failed"].includes(m.status) && m.direction === "out";
const last = (t: InboxThread) => t.messages[t.messages.length - 1];
const needsYou = (t: InboxThread) => t.messages.some(waiting) || !!openAsk(t.messages);
const DAY = 86_400_000;
const bare = (s: string | null | undefined) => (s ?? "").replace(/^\s*((re|fwd?)\s*:\s*)+/i, "").trim();
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function short(iso: string) {
  const d = new Date(iso), diff = Date.now() - d.getTime();
  if (diff < 60_000) return "Now";
  if (diff < 3_600_000) return `${Math.round(diff / 60_000)} min`;
  if (new Date().toDateString() === d.toDateString()) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (diff < 6 * DAY) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return d.toLocaleDateString("en-GB", { month: "short", day: "numeric" });
}
// times depend on the viewer's clock and time zone: render them only in the browser
function When({ iso, f }: { iso: string; f: (iso: string) => string }) {
  const mounted = useMounted();
  return <>{mounted ? f(iso) : ""}</>;
}
const long = (iso: string) => new Date(iso).toLocaleString("en-GB", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

async function post(url: string, body: Record<string, unknown>) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error ?? "Something went wrong"), { payment: json.payment ?? null });
  return json;
}

const Face = ({ t, size = 46 }: { t: InboxThread; size?: number }) =>
  t.look ? (
    <Crest look={t.look} size={size} />
  ) : (
    <span aria-hidden style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-full bg-soft-line text-[16px] font-[650]">
      {t.school.replace(/[^\p{L}]/gu, "").slice(0, 1).toUpperCase() || "?"}
    </span>
  );

const FILTERS = [
  ["all", "All"],
  ["action", "Need you"],
  ["unread", "Unread"],
  ["drafts", "Drafts"],
  ["replies", "Replies"],
  ["sent", "Sent"],
  ["awaiting", "No reply yet"],
] as const;
type Filter = (typeof FILTERS)[number][0];
const silent = (t: InboxThread) => last(t).direction === "out" && last(t).status === "sent" && Date.now() - Date.parse(at(last(t))) > 5 * DAY;
const FITS: Record<Filter, (t: InboxThread) => boolean> = {
  all: () => true,
  unread: (t) => t.messages.some(unread),
  action: needsYou,
  replies: (t) => t.messages.some((m) => m.direction === "in"),
  sent: (t) => t.messages.some((m) => m.direction === "out" && m.status === "sent"),
  drafts: (t) => t.messages.some(waiting),
  awaiting: silent,
};

// every conversation, one for each school: a list, and the open one beside it. on a phone the open one takes the page,
// with its school's landmark at the top
export function MessagesApp({ threads: initial, initialId, canSend, email, details = {}, header }: { threads: InboxThread[]; initialId: string | null; canSend: boolean; email: string | null; details?: Record<string, SchoolDetail>; header: React.ReactNode }) {
  const router = useRouter();
  const [threads, setThreads] = useState(initial);
  useEffect(() => {
    setThreads(initial);
  }, [initial]);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(initialId);

  const sorted = useMemo(() => [...threads].sort((a, b) => at(last(b)).localeCompare(at(last(a)))), [threads]);
  const needle = q.trim().toLowerCase();
  const shown = sorted.filter((t) => FITS[filter](t) && (!needle || [t.school, t.subject ?? "", t.contactEmail ?? "", ...t.messages.map((m) => `${m.subject ?? ""} ${m.summary ?? ""} ${m.body}`)].join(" ").toLowerCase().includes(needle)));
  const open = threads.find((t) => t.id === openId) ?? null;
  // a computer has room for one even before they choose
  const beside = open ?? shown[0] ?? null;
  // the one to look at first, larger and in its school's colour
  const lead = filter === "all" && !needle ? (shown.find((t) => needsYou(t) && t.look) ?? null) : null;

  function select(id: string | null) {
    setOpenId(id);
    try {
      const u = new URL(window.location.href);
      if (id) u.searchParams.set("t", id);
      else u.searchParams.delete("t");
      window.history.replaceState(null, "", u);
      if (window.matchMedia("(max-width: 1023px)").matches) window.scrollTo({ top: 0 });
    } catch {}
    const t = threads.find((x) => x.id === id);
    if (t?.messages.some(unread)) {
      setThreads((ts) => ts.map((x) => (x.id === id ? { ...x, messages: x.messages.map((m) => (unread(m) ? { ...m, read_at: new Date().toISOString() } : m)) } : x)));
      const ids = [...new Set(t.messages.filter(unread).map((m) => m.threadId))];
      void Promise.all(ids.map((tid) => post(`/api/threads/${tid}`, { action: "read" })))
        .then(() => router.refresh())
        .catch(() => {});
    }
  }

  // opening a thread from a link (?t=) marks it read too
  const marked = useRef(false);
  useEffect(() => {
    if (!marked.current && initialId) {
      marked.current = true;
      select(initialId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div className={open ? "max-lg:hidden" : ""}>{header}</div>
      <div className="lg:grid lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-8">
        <aside aria-label="Conversations" className={`min-w-0 lg:sticky lg:top-[84px] lg:max-h-[calc(100dvh-100px)] lg:self-start lg:overflow-y-auto lg:pb-4 lg:[scrollbar-width:thin] ${open ? "max-lg:hidden" : ""}`}>
          <div role="group" aria-label="Which messages" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden">
            {FILTERS.map(([k, label]) => {
              const n = k === "all" ? 0 : threads.filter(FITS[k]).length;
              if (k !== "all" && !n && filter !== k) return null;
              return (
                <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={chipClass(filter === k)}>
                  {label}
                  {n ? <span className={`font-medium tabular ${filter === k ? "opacity-70" : "text-muted"}`}>{n}</span> : null}
                </button>
              );
            })}
          </div>
          {threads.length > 5 && (
            <label className="mt-3 flex h-[50px] items-center gap-2.5 rounded-full bg-soft px-4 focus-within:shadow-[inset_0_0_0_1.5px_var(--foreground)]">
              <Search className="size-[19px] shrink-0 text-muted" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search messages" className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
              {q && (
                <button type="button" onClick={() => setQ("")} aria-label="Clear the search" className="grid size-9 place-items-center rounded-full text-muted hover:text-foreground">
                  <X className="size-[18px]" />
                </button>
              )}
            </label>
          )}
          {lead && <Lead t={lead} onOpen={() => select(lead.id)} />}
          <ul className="mt-3">
            {shown
              .filter((t) => t !== lead)
              .map((t, n) => {
                const l = last(t), isUnread = t.messages.some(unread), on = beside?.id === t.id;
                const tag = t.messages.some(waiting) ? (["Draft to read", "signal"] as const) : t.messages.some((m) => m.status === "scheduled") ? (["Going out soon", "plain"] as const) : null;
                return (
                  <li key={t.id}>
                    <button type="button" aria-current={on ? "true" : undefined} onClick={() => select(t.id)} className={`flex w-full items-stretch gap-3.5 rounded-[22px] px-1 text-left transition-colors lg:px-3 ${on ? "lg:bg-soft" : "lg:hover:bg-soft/70"}`}>
                      <span className="flex items-center">
                        <Face t={t} />
                      </span>
                      <span className={`flex min-h-[86px] min-w-0 flex-1 flex-col justify-center py-3 ${n && !lead ? "border-t border-line" : n ? "border-t border-line" : ""} ${on ? "lg:border-transparent" : ""}`}>
                        <span className="flex items-baseline justify-between gap-3">
                          <span className={`truncate text-[16.5px] leading-[1.3] ${isUnread ? "font-[700]" : "font-semibold"}`}>{t.school}</span>
                          <span className="flex shrink-0 items-center gap-2 text-[14.5px] text-muted tabular">
                            <When iso={at(l)} f={short} />
                            {isUnread && <span role="img" aria-label="Unread" className="size-2.5 rounded-full bg-signal" />}
                          </span>
                        </span>
                        <span className="truncate text-[15.5px] leading-[1.35]">{bare(t.subject ?? l.subject) || "No subject"}</span>
                        {tag ? (
                          <span className={`truncate text-[15px] leading-[1.35] ${tag[1] === "signal" ? "font-semibold text-signal" : "text-muted"}`}>{tag[0]}</span>
                        ) : (
                          <span className="truncate text-[15px] leading-[1.35] text-muted">
                            {l.direction === "out" ? "You: " : ""}
                            {flat(l.direction === "in" ? (l.summary ?? l.body) : l.body).slice(0, 90)}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
          {!shown.length && <p className="px-1 py-10 text-[16px] text-muted">{q ? "No email says that. Try a school's name." : "Nothing here."}</p>}
        </aside>

        <div className={`min-w-0 ${open ? "" : "hidden lg:block"}`}>{beside && <Conversation key={beside.id} t={beside} chosen={!!open} canSend={canSend} email={email} detail={beside.applicationId ? details[beside.applicationId] : undefined} onBack={() => select(null)} onChange={() => router.refresh()} />}</div>
      </div>
    </>
  );
}

function Lead({ t, onOpen }: { t: InboxThread; onOpen: () => void }) {
  const art = ART[t.look!], m = openAsk(t.messages), draft = t.messages.find(waiting);
  const by = m?.due_date ? `by ${shortDay(m.due_date)}` : null;
  return (
    <button type="button" onClick={onOpen} style={{ ["--sky" as string]: art.sky }} className={`relative isolate mt-4 block w-full overflow-hidden rounded-[26px] bg-[var(--sky)] p-4 text-left transition-transform hover:-translate-y-0.5 ${art.light ? "text-[#14111c]" : "text-white"}`}>
      <img src={cutOf(t.look!)} alt="" className="pointer-events-none absolute -top-1 right-3 -z-10 h-[116px] w-auto max-w-[38%] object-contain object-right-top opacity-95" />
      <span className="block max-w-[64%] truncate text-[15px] font-semibold">{t.school}</span>
      <span className="mt-0.5 line-clamp-3 min-h-[54px] max-w-[66%] font-serif text-[23px] leading-[1.14]">{bare((m ?? draft)?.subject) || "They wrote to you"}</span>
      <span className="mt-4 flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-white px-4 text-[16px] text-[#14111c]">
        <span className="truncate font-[650]">{draft ? "Read the reply we wrote" : m?.action_needed ? capital(m.action_needed) : "Read it"}</span>
        {!draft && by && <span className="shrink-0 text-[#5e5b6b]">{by}</span>}
      </span>
    </button>
  );
}

// one school's conversation: what it means for them, anything waiting for their yes, and the emails, newest first
function Conversation({ t, chosen, canSend, email, detail, onBack, onChange }: { t: InboxThread; chosen: boolean; canSend: boolean; email: string | null; detail?: SchoolDetail; onBack: () => void; onChange: () => void }) {
  // what they still want from the applicant comes first, however many newsletters came after it
  const todo = openAsk(t.messages);
  const letters = t.messages.filter((m) => !waiting(m)).reverse();
  const sent = todo ? [todo, ...letters.filter((m) => m !== todo)] : letters;
  const drafts = t.messages.filter(waiting);
  const [all, setAll] = useState(false);
  const [doing, setDoing] = useState(false);
  async function done(m: InboxMsg) {
    setDoing(true);
    try {
      await post(`/api/messages/${m.id}`, { action: "done" });
      toast.success("Done. It's off your list");
      onChange();
    } catch (e) {
      toast.error(capital(e instanceof Error ? e.message : "Couldn't save that"));
    }
    setDoing(false);
  }
  const shown = all || sent.length <= 3 ? sent : sent.slice(0, 2);
  const latestIn = letters.find((m) => m.direction === "in");
  const about = todo ?? latestIn;
  const l = last(t);
  const quiet = l.direction === "out" && l.status === "sent" ? Math.floor((Date.now() - Date.parse(at(l))) / DAY) : 0;
  const replyTo = latestIn?.from_email ?? t.contactEmail ?? [...t.messages].reverse().find((m) => m.direction === "out")?.to_email ?? "";
  // the same name as in the list: what they ask for, else the letter that waits to be read, else the newest
  const title = bare(todo?.subject ?? drafts[0]?.subject ?? t.subject ?? l.subject) || "No subject";
  const did = detail ? [...detail.followups.map((f) => ({ key: `f${f.title}`, text: f.title, note: f.status === "done" ? "Done" : f.status === "needs_you" ? "Needs you" : "Your agents are on it", hot: f.status === "needs_you", at: f.at })), ...detail.timeline.map((e) => ({ key: `e${e.at}${e.text}`, text: capital(e.text), note: null, hot: false, at: e.at }))].slice(0, 6) : [];
  return (
    <article aria-label={`${t.school}: ${title}`}>
      <Band
        sky={t.look ? { look: t.look } : { colour: "#3d3a52", thing: "envelope" }}
        plain={!chosen}
        low
        back={{ onClick: onBack, label: "Messages", className: "lg:hidden" }}
        tools={
          t.applicationId ? (
            <Link href={`/applications/${t.applicationId}`} className={skyPill}>
              Open the application
            </Link>
          ) : null
        }
        over={t.school}
        title={title}
      />
      <div className="space-y-6 px-5 pt-5 md:px-0 md:pt-6">
        {about && (about.summary || todo) && (
          <div className="px-1">
            {about.summary && <p className="max-w-[62ch] text-[18px] leading-[1.45] lg:text-[19px]">{about.summary}</p>}
            {todo ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-[20px] bg-[color-mix(in_oklab,var(--signal)_9%,var(--background))] px-5 py-3.5 [--quiet:var(--surface)]">
                <p className="min-w-0 flex-1 basis-[240px] text-[16.5px] font-semibold leading-[1.35]">
                  {capital(todo.action_needed!)}
                  {todo.due_date ? <span className="font-normal text-muted">, by {shortDay(todo.due_date)}</span> : null}
                </p>
                <Button variant="secondary" disabled={doing} onClick={() => void done(todo)}>
                  <Check className="size-[18px]" aria-hidden />
                  {doing ? "Saving…" : "I've done it"}
                </Button>
              </div>
            ) : !drafts.length ? (
              <p className="mt-3 flex items-center gap-2.5 text-[16px] font-semibold">
                <span aria-hidden className="grid size-7 place-items-center rounded-full bg-go text-white dark:text-neutral-950">
                  <Check className="size-4" strokeWidth={3} />
                </span>
                Nothing for you to do
              </p>
            ) : null}
          </div>
        )}
        {drafts.map((m) => (
          <DraftCard key={m.id} m={m} canSend={canSend} onChange={onChange} />
        ))}
        {quiet >= 5 && !drafts.length && <p className="rounded-[20px] bg-[color-mix(in_oklab,var(--signal)_9%,var(--background))] px-5 py-4 text-[16px] leading-[1.4]">No reply in {quiet} days. A short, polite follow-up usually helps.</p>}
        {!drafts.length && <Composer threadId={t.replyThreadId} canSend={canSend} replyTo={replyTo} intent={quiet >= 5 ? "follow_up" : "reply"} onChange={onChange} />}
        <div className="space-y-3">
          {shown.map((m, n) => (
            <Letter key={m.id} m={m} school={t.school} me={email} title={bare(m.subject).toLowerCase() === title.toLowerCase() ? null : bare(m.subject)} defaultOpen={n === 0 || m.status === "scheduled" || (m.direction === "in" && n < 2)} onChange={onChange} />
          ))}
          {shown.length < sent.length && (
            <button type="button" onClick={() => setAll(true)} className={buttonClass("secondary", "md", "w-full")}>
              <ChevronDown className="size-[18px]" aria-hidden />
              {sent.length - shown.length} earlier {sent.length - shown.length === 1 ? "email" : "emails"}
            </button>
          )}
        </div>
        {did.length > 0 && (
          <section aria-labelledby="did-h">
            <h2 id="did-h" className={`flex min-h-11 items-center ${h2Class}`}>
              What your agents did
            </h2>
            <ul className={`${softClass} px-5`}>
              {did.map((d, n) => (
                <li key={d.key} className={`flex min-h-[56px] items-center justify-between gap-4 py-3 text-[16px] leading-[1.35] ${n ? "border-t border-soft-line" : ""}`}>
                  <span className="min-w-0">
                    {d.text}
                    {d.note && <span className={`block text-[15px] ${d.hot ? "font-semibold text-signal" : "text-muted"}`}>{d.note}</span>}
                  </span>
                  {d.at && (
                    <span className="shrink-0 text-[15px] text-muted">
                      <When iso={d.at} f={short} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}

function Letter({ m, school, me, title, defaultOpen, onChange }: { m: InboxMsg; school: string; me: string | null; title: string | null; defaultOpen: boolean; onChange: () => void }) {
  const [open, setOpen] = useState(defaultOpen);
  const [busy, setBusy] = useState(false);
  const mine = m.direction === "out";
  const kind = m.purpose ? KIND[m.purpose] : null;
  return (
    <section className={`${mine ? "shadow-[inset_0_0_0_1.5px_var(--line)]" : "bg-soft"} rounded-[26px] [--quiet:var(--surface)]`}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-start justify-between gap-4 px-5 pb-3 pt-4 text-left md:px-6">
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="text-[17px] font-semibold">{mine ? "You" : m.from_name || school}</span>
            {kind && !mine && <Tag tone={kind[1]}>{kind[0]}</Tag>}
          </span>
          <span className="block truncate text-[15px] text-muted">{open ? (mine ? `To ${m.to_email ?? "the school"}${me ? `, from ${me}` : ""}` : (m.from_email ?? "")) : flat(m.direction === "in" ? (m.summary ?? m.body) : m.body).slice(0, 120)}</span>
        </span>
        <span className="shrink-0 pt-0.5 text-[15px] text-muted">
          <When iso={at(m)} f={open ? long : short} />
        </span>
      </button>
      {open && (
        <div className="px-5 pb-5 md:px-6 md:pb-6">
          {title && <p className="mb-2 text-[16px] font-semibold">{title}</p>}
          <div className="max-w-[68ch] whitespace-pre-wrap text-[16.5px] leading-[1.6] [overflow-wrap:anywhere]">{m.body}</div>
          {m.status === "scheduled" && (
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-soft-line pt-4 text-[15.5px]">
              <Clock className="size-[18px] text-muted" aria-hidden />
              <span className="flex-1">{m.send_after && Date.parse(m.send_after) > Date.now() ? <>Goes out at <When iso={m.send_after} f={(x) => new Date(x).toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" })} /></> : "Going out now"}</span>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await post(`/api/messages/${m.id}`, { action: "cancel" });
                    toast.success("Stopped. It's a draft again.");
                    onChange();
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "Too late");
                  }
                  setBusy(false);
                }}
              >
                <Undo2 className="size-4" aria-hidden /> Stop it
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

type Payment = { kind: "pack" | "request" | "pro" | "submission" | "limit"; label: string; note: string };

// a funding request waiting on payment: pay for it (or subscribe) and it sends straight after
function PayToSend({ messageId, pay }: { messageId: string; pay: Payment }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[20px] bg-surface p-4">
      <p className="min-w-0 flex-1 basis-56 text-[15.5px] leading-[1.4]">
        {pay.kind === "pack" ? `You've used the ones you had. Buy ${pay.label} and this goes straight away.` : pay.kind === "request" ? `Funding requests are ${pay.label} each. Pay and it goes straight away.` : `Your free sends are used. Pro (${pay.label}) covers this one and every other.`}
      </p>
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const j = await post("/api/billing/checkout", pay.kind === "pack" ? { kind: "pack", messageId } : pay.kind === "request" ? { kind: "request", messageId } : { kind: "pro" });
            window.location.assign(j.url);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Couldn't open the payment page");
            setBusy(false);
          }
        }}
      >
        {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
        {pay.kind === "pack" ? "Buy and send" : pay.kind === "request" ? `Pay ${pay.label} and send` : "Subscribe"}
      </Button>
    </div>
  );
}

// an email the agents wrote, waiting for their yes
function DraftCard({ m, canSend, onChange }: { m: InboxMsg; canSend: boolean; onChange: () => void }) {
  const [to, setTo] = useState(m.to_email ?? "");
  const [subject, setSubject] = useState(m.subject ?? "");
  const [body, setBody] = useState(m.body);
  const [busy, setBusy] = useState<string | null>(null);
  const [pay, setPay] = useState<Payment | null>(null);
  const dirty = to !== (m.to_email ?? "") || subject !== (m.subject ?? "") || body !== m.body;

  async function run(label: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(label);
    try {
      await fn();
      toast.success(ok);
      onChange();
    } catch (e) {
      const p = (e as { payment?: Payment | null }).payment;
      if (p) setPay(p);
      else toast.error(e instanceof Error ? e.message : "Couldn't do that");
    }
    setBusy(null);
  }
  const save = () => post(`/api/messages/${m.id}`, { action: "save", subject, body, to_email: to });
  const line = "flex items-center gap-3 border-b border-signal/15 text-[16px]";
  const field = "h-[50px] min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted/75";

  return (
    <section aria-label="An email for you to read" className="rounded-[26px] bg-[color-mix(in_oklab,var(--signal)_9%,var(--background))] p-5 [--quiet:var(--surface)] md:p-6">
      <h3 className="font-serif text-[25px] leading-[1.1] md:text-[28px]">{m.status === "failed" ? "This one didn't send" : "Read it, then send it"}</h3>
      {m.last_error && <p className="mt-1 text-[15px] text-stop">{m.last_error}</p>}
      <div className="mt-3">
        <label className={line}>
          <span className="w-16 shrink-0 text-muted">To</span>
          <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="The school's official address" className={field} />
        </label>
        <label className={line}>
          <span className="w-16 shrink-0 text-muted">About</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What it's about" className={`${field} font-semibold`} />
        </label>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={Math.min(20, Math.max(3, body.split("\n").reduce((n, x) => n + Math.max(1, Math.ceil(x.length / 72)), 0) + 1))} aria-label="The email" className="mt-3 w-full resize-y bg-transparent text-[16.5px] leading-[1.6] outline-none" />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {canSend ? (
          <Button
            size="lg"
            disabled={!!busy || !to.trim()}
            onClick={() =>
              run(
                "send",
                async () => {
                  if (dirty) await save();
                  await post(`/api/messages/${m.id}`, { action: "send" });
                },
                "It goes out in a few minutes. You can still stop it.",
              )
            }
          >
            {busy === "send" ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : <Send className="size-[18px]" aria-hidden />}
            Send it
          </Button>
        ) : (
          <a href={`mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`} className={buttonClass("primary", "lg")}>
            <Mail className="size-[18px]" aria-hidden /> Open in my email
          </a>
        )}
        {dirty && (
          <Button variant="secondary" size="lg" disabled={!!busy} onClick={() => run("save", save, "Saved")}>
            Save
          </Button>
        )}
        {!canSend && (
          <Button variant="secondary" size="lg" disabled={!!busy || dirty} onClick={() => run("mark", () => post(`/api/messages/${m.id}`, { action: "mark_sent" }), "Marked as sent")}>
            I sent it
          </Button>
        )}
        <Button variant="ghost" size="lg" className="ml-auto !px-4" disabled={!!busy} onClick={() => run("discard", () => post(`/api/messages/${m.id}`, { action: "discard" }), "Thrown away")}>
          <Trash2 className="size-[18px]" aria-hidden /> Throw it away
        </Button>
      </div>
      {pay && <PayToSend messageId={m.id} pay={pay} />}
    </section>
  );
}

// their answer: write it, or have it written
function Composer({ threadId, canSend, replyTo, intent, onChange }: { threadId: string; canSend: boolean; replyTo: string; intent: "reply" | "follow_up"; onChange: () => void }) {
  const [body, setBody] = useState("");
  const [writing, setWriting] = useState(false);
  const [subject, setSubject] = useState<string | undefined>();
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [asking, setAsking] = useState(false);

  async function draft() {
    setBusy("ai");
    try {
      const r = await post(`/api/threads/${threadId}`, { action: "draft_ai", intent, notes: notes || undefined });
      setBody(r.body);
      setSubject(r.subject);
      setAsking(false);
      setWriting(true);
      setNotes("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't write it");
    }
    setBusy(null);
  }
  async function submit(send: boolean) {
    setBusy(send ? "send" : "save");
    try {
      const r = await post(`/api/threads/${threadId}`, { action: "reply", body, subject, to: replyTo, send });
      if (send && !r.sent) toast.error(r.error ?? "Saved as a draft. It couldn't send");
      else toast.success(send ? "It goes out in a few minutes. You can still stop it." : "Saved as a draft");
      setBody("");
      setSubject(undefined);
      setWriting(false);
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save it");
    }
    setBusy(null);
  }

  if (!writing && !asking)
    return (
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={() => setAsking(true)}>
          <Sparkles className="size-[18px]" aria-hidden />
          {intent === "follow_up" ? "Write a follow-up for me" : "Write a reply for me"}
        </Button>
        <Button size="lg" variant="secondary" onClick={() => setWriting(true)}>
          Write it myself
        </Button>
      </div>
    );
  if (asking)
    return (
      <form
        className={`${softClass} grid gap-3 p-5 md:p-6`}
        onSubmit={(e) => {
          e.preventDefault();
          void draft();
        }}
      >
        <label htmlFor={`notes-${threadId}`} className="text-[17px] font-semibold">
          What should it say? <span className="font-normal text-muted">You can leave this empty</span>
        </label>
        <Input id={`notes-${threadId}`} autoFocus value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ask if the date can move by a week" />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="lg" disabled={busy === "ai"}>
            {busy === "ai" ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : <Sparkles className="size-[18px]" aria-hidden />}
            {busy === "ai" ? "Writing…" : "Write it"}
          </Button>
          <Button type="button" size="lg" variant="secondary" onClick={() => setAsking(false)}>
            Cancel
          </Button>
        </div>
      </form>
    );
  return (
    <div className={`${softClass} p-5 md:p-6`}>
      <p className="text-[15px] text-muted">{replyTo ? `To ${replyTo}` : "Your reply"}</p>
      {subject && <p className="mt-1 text-[16px] font-semibold">{subject}</p>}
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={Math.min(16, Math.max(5, Math.ceil(body.length / 70)))} autoFocus aria-label="Your reply" className="mt-3" />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {canSend ? (
          <Button size="lg" disabled={!body.trim() || !!busy} onClick={() => submit(true)}>
            {busy === "send" ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : <Send className="size-[18px]" aria-hidden />}
            Send
          </Button>
        ) : (
          <Link href="/settings" className={buttonClass("primary", "lg")}>
            Connect Gmail to send
          </Link>
        )}
        <Button size="lg" variant="secondary" disabled={!body.trim() || !!busy} onClick={() => submit(false)}>
          Save for later
        </Button>
        <Button
          size="lg"
          variant="ghost"
          disabled={!!busy}
          onClick={() => {
            setWriting(false);
            setBody("");
            setSubject(undefined);
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
