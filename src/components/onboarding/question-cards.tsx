"use client";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Info, LoaderCircle, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AskControls } from "@/components/questions/ask-controls";
import { DECK_MAX, wantsNextSet } from "@/lib/card-deck";
import type { Ask } from "@/lib/ask";

// setup's last screen (app/onboarding, founder 10 dec 2026): "a few things only you know". a set of up to ten cards
// (api/questions/deck, lib/card-deck): what school forms ask that no CV or transcript answers, a school's waiting
// question first. each answer is saved straight to the profile through the same route as every other card
// (api/questions), so nothing here needs an AI call. answer at least six of a full set and the next set comes; fewer,
// and the screen ends there. the whole screen can be left (Finish later), and any card skipped for now: a skip isn't
// saved, so the profile and the chat panel ask it again later (the next set here leaves it out).

type Card = Ask & { source: "portal" | "sharpen" | "detail"; why: string | null; topic: string | null };
type Deck = { cards: Card[]; readiness: number; left: number };

const pad = (k: number) => String(k).padStart(2, "0");

export function QuestionCards({ busy, onFinish, onBack }: { busy: boolean; onFinish: () => void; onBack: () => void }) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [set, setSet] = useState(1);
  const [i, setI] = useState(0);
  const [marks, setMarks] = useState<Record<number, "done" | "skipped">>({});
  const [shown, setShown] = useState<string[]>([]); // the cards of the sets before this one: the next set is all new
  const [answeredTotal, setAnsweredTotal] = useState(0);
  const [carried, setCarried] = useState<{ answered: number; of: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [readiness, setReadiness] = useState<number | null>(null);
  const [savedTopic, setSavedTopic] = useState<string | null>(null);

  async function load(exclude: string[]) {
    setLoading(true);
    setFailed(false);
    const q = new URLSearchParams({ limit: String(DECK_MAX) });
    if (exclude.length) q.set("exclude", exclude.join(","));
    const r = await fetch(`/api/questions/deck?${q}`, { cache: "no-store" }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => null)) as Deck | null) : null;
    if (!j) {
      setFailed(true);
      setLoading(false);
      return;
    }
    setDeck(j);
    setReadiness(j.readiness);
    setI(0);
    setMarks({});
    setLoading(false);
  }

  useEffect(() => {
    void load([]);
  }, []);

  const cards = deck?.cards ?? [];
  const n = cards.length;
  const card = i < n ? cards[i] : null;
  const answeredHere = Object.values(marks).filter((m) => m === "done").length;
  const skippedHere = cards.map((_, k) => k).filter((k) => marks[k] === "skipped");
  const more = Math.max(0, (deck?.left ?? 0) - n);
  const lockedAnswer = !!card && marks[i] === "done" && card.source === "portal"; // a school's question is answered once

  // the end of a set: six or more answered out of a full set brings the next one; otherwise this screen is done.
  // the next set leaves out every card already shown: a skip isn't saved, so it would come straight back, and an
  // answer read back a moment late would too
  function endOfSet(m: Record<number, "done" | "skipped">) {
    const answered = Object.values(m).filter((x) => x === "done").length;
    if (wantsNextSet(answered, n)) {
      const before = [...shown, ...cards.flatMap((c) => (c.id ? [c.id] : []))].slice(-100);
      setShown(before);
      setCarried({ answered, of: n });
      setSet((s) => s + 1);
      setSavedTopic(null);
      void load(before);
    } else setI(n);
  }

  // on to the next card not yet answered: the next in line the first time through, the next skipped one after
  // "Answer them now"
  function advance(m: Record<number, "done" | "skipped">) {
    setMarks(m);
    setErr("");
    const k = cards.findIndex((_, x) => x > i && m[x] !== "done");
    if (k >= 0) setI(k);
    else endOfSet(m);
  }

  async function answer(value: string | null) {
    if (!card || saving) return;
    setSaving(true);
    setErr("");
    const r = await fetch("/api/questions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: card.id, answer: value, from: "setup" }) }).catch(() => null);
    const j = (r ? await r.json().catch(() => ({})) : {}) as { error?: string };
    setSaving(false);
    if (!r?.ok) {
      const e = j.error ?? "Couldn't save that. Try again.";
      setErr(e.charAt(0).toUpperCase() + e.slice(1));
      return;
    }
    if (marks[i] !== "done") setAnsweredTotal((t) => t + 1);
    setSavedTopic(card.source === "portal" ? "Your answer" : (card.topic ?? "Your answer"));
    advance({ ...marks, [i]: "done" });
    // the meter moves with each answer
    fetch("/api/questions/next", { cache: "no-store" })
      .then((x) => (x.ok ? (x.json() as Promise<{ readiness?: number }>) : null))
      .then((x) => x && typeof x.readiness === "number" && setReadiness(x.readiness))
      .catch(() => {});
  }

  function skip() {
    if (!card) return;
    setSavedTopic(null);
    advance({ ...marks, [i]: marks[i] === "done" ? "done" : "skipped" });
  }

  const goTo = (k: number) => {
    setErr("");
    setSavedTopic(null);
    setI(k);
  };

  const topicOf = (c: Card) => (c.source === "portal" ? "a school's question" : (c.topic ?? "").toLowerCase());
  const peek = i >= n ? "" : i === n - 1 ? "Last card in this set" : `Next · ${cards[i + 1].source === "portal" ? "A school's question" : (cards[i + 1].topic ?? "")}`;

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0 flex-1 basis-80">
          <p className="label-mono">Step 6 of 6 · optional{set > 1 ? ` · set ${set}` : ""}</p>
          <h1 className="mt-2 text-[34px] font-bold leading-[1.05] tracking-[-0.045em] sm:text-[42px]">A few things only you know</h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">
            {set > 1
              ? "More of what school forms ask. The same deal: each answer is saved as you give it, and you can stop whenever you like."
              : n === 1
                ? "Your agents have read your documents. This is the one question school forms ask that they don't answer."
                : n > 1
                  ? `Your agents have read your documents. These ${n} are what school forms ask that no document answers.`
                  : "Your agents have read your documents. These are what school forms ask that no document answers."}
          </p>
        </div>
        {readiness !== null ? (
          <div className="w-full max-w-[220px] space-y-2 pb-1">
            <div className="flex items-baseline justify-between">
              <span className="text-[12.5px] font-semibold">Form-ready</span>
              <span className="tabular font-serif text-[26px] leading-none">{readiness}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-ink" style={{ width: `${readiness}%` }} />
            </div>
            <p className="text-[11.5px] text-muted">How much of a typical form your agents can fill</p>
          </div>
        ) : null}
      </div>

      {carried && card && i === 0 ? (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-go/30 bg-go/[0.05] px-4 py-3 text-[13.5px]">
          <Check className="size-4 shrink-0 text-go" aria-hidden />
          You answered {carried.answered} of {carried.of}. Here {n === 1 ? "is one more" : `are ${n} more`}.
        </p>
      ) : null}

      {loading ? (
        <div className="flex h-72 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-[14px] text-muted" aria-live="polite">
          <LoaderCircle className="size-4 animate-spin" aria-hidden /> {set > 1 ? "Getting the next set…" : "Finding what your documents didn't answer…"}
        </div>
      ) : failed ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-[14px] leading-relaxed text-muted" role="status">
          Your questions didn&apos;t load. Nothing is lost: they wait on your profile, and your agents ask on WhatsApp when a form needs an answer.
        </div>
      ) : card ? (
        <div className="relative pb-9">
          <div aria-hidden className="absolute inset-x-11 bottom-0 h-20 rounded-2xl border border-line bg-neutral-100 dark:bg-neutral-900" />
          <div aria-hidden className="absolute inset-x-5 bottom-[9px] flex h-20 items-end justify-center rounded-2xl border border-line bg-surface pb-1.5">
            <span className="label-mono truncate px-4 text-[10.5px]">{peek}</span>
          </div>

          <article aria-label={`Question ${i + 1} of ${n}`} className="relative z-[1] overflow-hidden rounded-2xl border border-neutral-300 bg-surface shadow-lift dark:border-neutral-700">
            <div className="flex items-center justify-between gap-3 border-b border-neutral-100 px-5 py-3.5 sm:px-7 dark:border-neutral-800">
              <span className={`inline-flex min-w-0 items-center gap-2 text-[13px] font-semibold ${card.source === "portal" ? "text-signal" : ""}`}>
                <span className={`size-2 shrink-0 rounded-full ${card.source === "portal" ? "bg-signal" : "bg-brand"}`} aria-hidden />
                <span className="truncate">{card.source === "portal" ? `${card.topic ?? "A school"} is waiting on this` : card.topic}</span>
              </span>
              <span className="flex shrink-0 items-center gap-3">
                {savedTopic ? (
                  <span role="status" className="hidden items-center gap-1.5 rounded-full bg-go/10 px-2.5 py-1 text-[12px] font-semibold text-go sm:inline-flex">
                    <Check className="size-3.5" aria-hidden /> Saved
                  </span>
                ) : null}
                <span className="label-mono tabular">
                  {pad(i + 1)} / {pad(n)}
                </span>
              </span>
            </div>

            <div className="space-y-5 px-5 py-6 sm:px-7">
              <h2 className="font-serif text-[25px] leading-[1.18] sm:text-[30px]">{card.question}</h2>
              {lockedAnswer ? (
                <p className="text-[14px] text-muted">Answered. A school&apos;s question is answered once; ask Ivyward AI if it needs changing.</p>
              ) : (
                <AskControls key={card.id ?? card.question} ask={card} busy={saving} onAnswer={(v) => void answer(v)} />
              )}
              {card.why ? (
                <p className="flex gap-2 text-[13px] leading-relaxed text-muted">
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    <strong className="font-semibold text-foreground">Why we ask.</strong> {card.why}
                  </span>
                </p>
              ) : null}
              {err ? (
                <p className="text-[13px] text-stop" role="alert">
                  {err}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 bg-background/60 px-3 py-3 sm:px-5 dark:border-neutral-800">
              {i > 0 ? (
                <button type="button" onClick={() => goTo(i - 1)} aria-label="Previous card" className="grid size-11 place-items-center rounded-xl border border-line bg-surface hover:bg-neutral-50 dark:hover:bg-neutral-900">
                  <ArrowLeft className="size-4" aria-hidden />
                </button>
              ) : null}
              <button type="button" onClick={skip} disabled={saving} className="h-11 rounded-xl px-3.5 text-[14px] font-semibold text-muted hover:text-foreground disabled:opacity-50">
                Skip for now
              </button>
              {marks[i] === "done" ? (
                <Button className="ml-auto" onClick={() => (i + 1 < n ? goTo(i + 1) : endOfSet(marks))}>
                  Next
                </Button>
              ) : (
                <span className="ml-auto hidden text-[12px] text-muted sm:inline">{saving ? "Saving…" : "Your answer saves as you give it"}</span>
              )}
            </div>
          </article>
        </div>
      ) : deck ? (
        <article className="space-y-4 rounded-2xl border border-neutral-300 bg-surface p-7 shadow-lift sm:p-9 dark:border-neutral-700">
          <span className="grid size-12 place-items-center rounded-xl bg-go/10 text-go">
            <Check className="size-6" aria-hidden />
          </span>
          <h2 className="font-serif text-[28px] leading-[1.15] sm:text-[32px]">{answeredTotal || n ? "That's everything for now" : "Nothing to ask right now"}</h2>
          <p className="max-w-xl text-[15px] leading-relaxed text-muted">
            {answeredTotal || n
              ? `${answeredTotal ? `You answered ${answeredTotal} question${answeredTotal === 1 ? "" : "s"}. ` : ""}Your agents fill the standard sections of a form from your answers. When a school asks something new, it comes to you as a card on WhatsApp, and your answer is saved for every form after it.`
              : "Your documents and earlier answers already cover what forms ask. When a school asks something new, it comes to you as a card on WhatsApp."}
          </p>
          {skippedHere.length ? (
            <p className="text-[13.5px] text-muted">
              {skippedHere.length === 1 ? "1 card skipped. " : `${skippedHere.length} cards skipped. `}
              <button type="button" onClick={() => goTo(skippedHere[0])} className="font-semibold text-foreground underline decoration-current/30 underline-offset-4">
                Answer {skippedHere.length === 1 ? "it" : "them"} now
              </button>
            </p>
          ) : null}
          {more ? <p className="text-[13.5px] text-muted">{more === 1 ? "One more quick question waits on your profile" : `${more} more quick questions wait on your profile`}, for when you have a minute.</p> : null}
          <div className="flex flex-wrap gap-3 pt-1">
            <Button size="lg" disabled={busy} onClick={onFinish}>
              {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
              {busy ? "Starting your agents…" : "Go to my dashboard"}
            </Button>
          </div>
        </article>
      ) : null}

      {n && !loading ? (
        <div className="space-y-2">
          <ol aria-label={card ? `Card ${i + 1} of ${n}` : `${answeredHere} of ${n} answered`} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
            {cards.map((c, k) => (
              <li key={c.id ?? k} className="h-1 overflow-hidden rounded-full bg-line">
                {k === i ? (
                  <span className="block h-full rounded-full bg-brand" />
                ) : marks[k] === "done" ? (
                  <span className="block h-full rounded-full bg-ink" />
                ) : marks[k] === "skipped" ? (
                  <span className="block h-full rounded-full bg-neutral-400 dark:bg-neutral-600" />
                ) : null}
              </li>
            ))}
          </ol>
          <p className="text-[12.5px] text-muted">
            {card ? `${i + 1} of ${n}${i < n - 1 ? ` · next: ${topicOf(cards[i + 1])}` : " · the last in this set"}` : `${answeredHere} of ${n} answered in this set`}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        <p className="flex max-w-xl gap-2.5 text-[12.5px] leading-relaxed text-muted">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Each answer is saved to your profile the moment you give it. We never ask for passport or ID numbers.</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="lg" onClick={onBack}>
            Back
          </Button>
          {card || loading || failed ? (
            <Button variant="secondary" size="lg" disabled={busy} onClick={onFinish}>
              {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
              Finish later
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
