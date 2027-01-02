"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, CircleCheck, LoaderCircle, Lock, PenLine } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Clamp } from "@/components/ui/clamp";
import { Textarea } from "@/components/ui/field";
import { h2Class } from "@/components/ui/page";
import { pieces, type Mark } from "@/lib/essay-marks";
import type { EssayLock } from "@/lib/signed";

export interface EssayData {
  id: string;
  title: string;
  kind: string;
  prompt: string | null;
  wordLimit: number | null;
  version: number;
  content: string;
  author: string;
  critique: {
    status?: string;
    round?: number;
    score?: number | null;
    unsupported_claims?: string[];
    issues?: { severity: string; issue: string; fix: string }[];
    summary?: string;
    hit_round_cap?: boolean;
    edited_by_user?: boolean;
  } | null;
  marks: Mark[]; // the words a fact stands behind, and the ones a suggestion is about
  approved: boolean;
  versions: number;
  working: boolean;
}

const words = (t: string) => (t.trim().match(/\S+/g) ?? []).length;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
type State = "working" | "approved" | "fix" | "ready" | "review" | "waiting";
const claimsOf = (e: EssayData) => (e.critique?.edited_by_user ? [] : (e.critique?.unsupported_claims ?? []));
const stateOf = (e: EssayData): State => (e.working ? "working" : e.approved ? "approved" : !e.version ? "waiting" : claimsOf(e).length ? "fix" : e.critique?.edited_by_user || e.critique?.status === "ready" || e.critique?.hit_round_cap ? "ready" : "review");

const PILL: Record<State, { text: string; className: string }> = {
  working: { text: "Being written", className: "bg-[var(--quiet)] text-muted" },
  approved: { text: "Approved", className: "bg-go/12 text-go" },
  fix: { text: "Check it", className: "bg-signal text-white dark:text-neutral-950" },
  ready: { text: "Read it", className: "bg-ink text-on-ink" },
  review: { text: "Being checked", className: "bg-[var(--quiet)] text-muted" },
  waiting: { text: "Not started", className: "bg-[var(--quiet)] text-muted" },
};
function StatePill({ state }: { state: State }) {
  const p = PILL[state];
  return (
    <span className={`inline-flex min-h-7 items-center gap-1.5 self-start rounded-full px-2.5 text-[13.5px] font-semibold ${p.className}`}>
      {state === "approved" ? <Check className="size-3.5" strokeWidth={2.6} aria-hidden /> : state === "working" ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : null}
      {p.text}
    </span>
  );
}

// one essay, to read: the text in the serif with its facts underlined, and beside it what the check found and the two
// things they can do, approve it or ask for a change. they can also write in it themselves
function Essay({ e, lock, place }: { e: EssayData; lock: EssayLock; place: string | null }) {
  const [text, setText] = useState(e.content);
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const router = useRouter();
  const dirty = text !== e.content;
  const count = words(text);
  const over = e.wordLimit ? count > e.wordLimit : false;
  const c = e.critique ?? {};
  const open = lock === "open";
  const claims = claimsOf(e);
  const issues = c.edited_by_user ? [] : (c.issues ?? []);

  async function act(body: Record<string, unknown>, label: string, ok: string) {
    setBusy(label);
    const res = await fetch(`/api/artifacts/${e.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't save that");
    else toast.success(ok);
    setBusy(null);
    router.refresh();
    return res.ok;
  }

  const head = (
    <>
      {place && <p className="text-[15px] font-medium text-muted">{place}</p>}
      <h3 className="mt-0.5 font-serif text-[30px] leading-[1.08] [overflow-wrap:anywhere] lg:text-[38px]">{cap(e.title)}</h3>
      {e.prompt && (
        <div className="mt-2.5 max-w-[62ch] text-[16px] leading-[1.45] text-muted">
          <Clamp lines={3} more="Show the whole question">
            {e.prompt}
          </Clamp>
        </div>
      )}
    </>
  );

  if (!e.version)
    return (
      <article className="rounded-[26px] bg-soft p-6 lg:p-8">
        {head}
        <p className="mt-4 flex items-center gap-2 text-[16px]">
          {e.working ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          {e.working ? "Your agents are writing the first draft." : "No draft yet."}
        </p>
      </article>
    );

  return (
    <article className="lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-x-12">
      <div className="min-w-0">
        {head}
        {editing ? (
          <textarea
            value={text}
            onChange={(ev) => setText(ev.target.value)}
            autoFocus
            rows={Math.min(30, Math.max(10, Math.ceil(text.length / 62)))}
            aria-label={`${e.title} text`}
            className="mt-5 w-full resize-y rounded-[22px] bg-soft px-5 py-5 font-serif text-[18px] !font-normal leading-[1.65] !tracking-normal outline-none focus:shadow-[inset_0_0_0_1.5px_var(--foreground)] lg:text-[19.5px]"
          />
        ) : (
          <div className="mt-5 max-w-[66ch] space-y-[0.9em] font-serif text-[18px] !font-normal leading-[1.68] !tracking-normal lg:text-[20px]">
            {pieces(e.content, e.marks).map((p, n) => (
              <p key={n}>
                {p.map((x, k) =>
                  x.kind === "fact" ? (
                    <span key={k} title={x.from ? `From your profile: ${x.from}` : undefined} className="underline decoration-go/45 decoration-2 underline-offset-[5px]">
                      {x.text}
                    </span>
                  ) : x.kind === "note" ? (
                    <mark key={k} className="rounded-[5px] bg-[#ffdf8f] box-decoration-clone px-0.5 text-[#2a1e00]">
                      {x.text}
                    </mark>
                  ) : (
                    x.text
                  ),
                )}
              </p>
            ))}
          </div>
        )}
      </div>

      <aside aria-label={`About ${e.title}`} className="mt-7 self-start rounded-[26px] bg-soft p-5 [--quiet:var(--surface)] lg:sticky lg:top-[92px] lg:mt-0">
        <ul className="space-y-3 text-[16px] leading-[1.4]">
          {claims.length ? (
            <li className="flex gap-3">
              <CircleAlert className="mt-0.5 size-5 shrink-0 text-stop" aria-hidden />
              <span>
                <span className="font-semibold">{claims.length === 1 ? "One line isn't in your profile." : `${claims.length} lines aren't in your profile.`}</span> Correct or remove {claims.length === 1 ? "it" : "them"} before you approve.
                <span className="mt-2 block space-y-1.5">
                  {claims.map((u) => (
                    <span key={u} className="block rounded-[14px] bg-surface px-3 py-2 text-[15px]">
                      {u}
                    </span>
                  ))}
                </span>
              </span>
            </li>
          ) : (
            <li className="flex gap-3">
              <CircleCheck className="mt-0.5 size-5 shrink-0 text-go" aria-hidden />
              <span>{c.edited_by_user ? "Your own words." : "Every claim is in your profile."}</span>
            </li>
          )}
          {issues.slice(0, 4).map((i, n) => (
            <li key={n} className="flex gap-3">
              <span aria-hidden className="mt-1 size-4 shrink-0 rounded-[5px] bg-[#ffc44d]" />
              <span>
                <span className="font-semibold">{n === 0 ? (issues.length === 1 ? "One suggestion. " : `${Math.min(4, issues.length)} suggestions. `) : ""}</span>
                {cap(i.fix || i.issue).replace(/([^.!?])$/, "$1.")}
              </span>
            </li>
          ))}
          <li className="flex gap-3">
            <PenLine className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
            <span className={over ? "font-semibold text-stop" : ""}>
              {e.wordLimit ? `${count} of ${e.wordLimit} words` : `${count} words`}
              {over ? ", over the limit" : ""}
              {e.author === "user" && !dirty ? ", written by you" : ""}
            </span>
          </li>
        </ul>

        {open && (
          <div className="mt-5 grid gap-2 border-t border-soft-line pt-5">
            {editing ? (
              <>
                <Button size="lg" disabled={!dirty || !!busy} onClick={() => act({ action: "save", content: text }, "save", "Your edit is saved").then((ok) => ok && setEditing(false))}>
                  {busy === "save" ? "Saving…" : "Save my edit"}
                </Button>
                <Button
                  variant="secondary"
                  disabled={!!busy}
                  onClick={() => {
                    setText(e.content);
                    setEditing(false);
                  }}
                >
                  Cancel
                </Button>
              </>
            ) : asking ? (
              <form
                className="grid gap-2"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  void act({ action: "revise", notes }, "revise", "Your agents are changing it").then((ok) => {
                    if (!ok) return;
                    setNotes("");
                    setAsking(false);
                  });
                }}
              >
                <label htmlFor={`ask-${e.id}`} className="text-[16px] font-semibold">
                  What should change?
                </label>
                <Textarea id={`ask-${e.id}`} rows={3} value={notes} onChange={(ev) => setNotes(ev.target.value)} placeholder="A shorter opening, and more about my work at Kuda" autoFocus />
                <Button type="submit" size="lg" disabled={!!busy || e.working || !notes.trim()}>
                  {busy === "revise" ? "Sending…" : "Ask for this change"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setAsking(false)}>
                  Cancel
                </Button>
              </form>
            ) : (
              <>
                <Button size="lg" disabled={e.approved || !!busy || e.working || over} title={over ? "Over the word limit" : ""} onClick={() => act({ action: "approve", version: e.version }, "approve", "Approved as yours")}>
                  {e.approved ? <Check className="size-5" aria-hidden /> : null}
                  {busy === "approve" ? "Approving…" : e.approved ? "Approved" : "Approve as mine"}
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" disabled={!!busy || e.working} onClick={() => setAsking(true)} className="!px-2">
                    Ask for a change
                  </Button>
                  <Button variant="secondary" disabled={!!busy || e.working} onClick={() => setEditing(true)} className="!px-2">
                    Edit it myself
                  </Button>
                </div>
                {!e.approved && <p className="mt-1 text-[15px] leading-[1.4] text-muted">Approving means it&apos;s yours, and every fact in it is true.</p>}
              </>
            )}
          </div>
        )}
      </aside>
    </article>
  );
}

// the essays as cards, and the one that's open under them
export function EssayTabs({ essays, lock = "open", applicationId, school }: { essays: EssayData[]; lock?: EssayLock; applicationId?: string; school: string }) {
  const firstOpen = essays.findIndex((x) => !x.approved);
  // signed or sent: the cards are enough until they open one
  const [i, setI] = useState(lock !== "open" ? -1 : firstOpen >= 0 ? firstOpen : 0);
  const at = Math.min(i, essays.length - 1), cur = essays[at] as EssayData | undefined;
  // a piece was just approved: go to the next one that isn't, or up to the signature when none is left, so the
  // applicant never has to work out what comes next
  const done = essays.filter((x) => x.approved).length;
  const before = useRef(done);
  useEffect(() => {
    if (done > before.current) {
      const next = essays.findIndex((x) => !x.approved && !x.working && x.kind !== "video_or_interview");
      if (next >= 0) setI(next);
      else {
        const sign = document.getElementById("sign");
        sign?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
        (sign?.querySelector("input[type=checkbox]") as HTMLElement | null)?.focus({ preventScroll: true });
      }
    }
    before.current = done;
  }, [done, essays]);
  return (
    <section id="essays" aria-labelledby="essays-h" className="scroll-mt-24">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id="essays-h" className={h2Class}>
          Your essays
        </h2>
        <span className="text-[15px] text-muted tabular">
          {done} of {essays.length} approved
        </span>
      </div>
      {lock !== "open" && <Signed lock={lock} applicationId={applicationId} />}
      {(essays.length > 1 || lock !== "open") && (
        <div role="tablist" aria-label="Essays" className="-mx-5 mt-1 flex snap-x gap-2.5 overflow-x-auto scroll-px-5 px-5 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-4 md:px-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
          {essays.map((x, n) => (
            <button
              key={x.id}
              role="tab"
              aria-selected={n === at}
              onClick={() => setI(n === at && lock !== "open" ? -1 : n)}
              className={`flex min-h-[150px] w-[min(62vw,230px)] shrink-0 snap-start flex-col rounded-[22px] p-4 text-left transition-colors md:w-auto ${n === at ? "bg-[color-mix(in_srgb,var(--sky)_13%,var(--background))] shadow-[inset_0_0_0_2px_var(--sky)]" : "bg-soft hover:bg-soft-line/60"}`}
            >
              <StatePill state={stateOf(x)} />
              <span className="mt-3 line-clamp-2 font-serif text-[20px] leading-[1.12] [overflow-wrap:anywhere]">{cap(x.title)}</span>
              {x.content && <span className="mt-1.5 line-clamp-2 font-serif text-[15.5px] !font-normal leading-[1.35] !tracking-normal text-muted">&ldquo;{x.content.replace(/\s+/g, " ").trim().slice(0, 110)}</span>}
            </button>
          ))}
        </div>
      )}
      {cur && (
        <div className={essays.length > 1 || lock !== "open" ? "mt-7 lg:mt-9" : "mt-1"}>
          <Essay key={`${cur.id}:${cur.version}`} e={cur} lock={lock} place={essays.length > 1 ? `${school}, essay ${at + 1} of ${essays.length}` : null} />
        </div>
      )}
    </section>
  );
}

// signed or sent: the essays are shown as they were signed (lib/signed). a signed application can be reopened
function Signed({ lock, applicationId }: { lock: Exclude<EssayLock, "open">; applicationId?: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function reopen() {
    setBusy(true);
    const res = await fetch(`/api/applications/${applicationId}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "reopen_packet" }) });
    if (!res.ok) toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't reopen it");
    else toast.success("Reopened. Sign again when you're done");
    setBusy(false);
    router.refresh();
  }
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-soft px-4 py-3 text-[15.5px] leading-[1.4] [--quiet:var(--surface)]">
      <p className="flex min-w-0 flex-1 basis-64 items-start gap-2.5">
        <Lock className="mt-0.5 size-[18px] shrink-0 text-muted" aria-hidden />
        <span>{lock === "signed" ? "You signed these. To change one, reopen the application: your agents stop, and you sign again when you're done." : "These are the essays the school has."}</span>
      </p>
      {lock === "signed" && applicationId && (
        <Button size="sm" variant="secondary" disabled={busy} onClick={reopen}>
          {busy ? "Reopening…" : "Reopen to edit"}
        </Button>
      )}
    </div>
  );
}
