"use client";
import { useMemo, useState } from "react";
import { Check, LoaderCircle, Mic, Search } from "lucide-react";
import type { Ask } from "@/lib/ask";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { useDictation } from "@/components/ui/use-dictation";

// the answer controls for one question: buttons for a short list, a search for a long one, yes/no, a date, or a
// text box. every question can also take a typed answer ("Other") or be skipped as not applying.
export function AskControls({ ask, onAnswer, busy, compact }: { ask: Ask; onAnswer: (answer: string | null) => void; busy?: boolean; compact?: boolean }) {
  const [other, setOther] = useState(ask.kind === "text");
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [date, setDate] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const portal = !!ask.id;

  const shown = useMemo(() => {
    if (ask.kind !== "search") return ask.options;
    const q = query.trim().toLowerCase();
    return (q ? ask.options.filter((o) => o.toLowerCase().includes(q)) : ask.options).slice(0, 8);
  }, [ask, query]);

  const choose = (v: string | null) => {
    if (busy) return;
    setPicked(v ?? "__skip");
    onAnswer(v);
  };

  const chip = (o: string, wide = false) => (
    <button
      key={o}
      type="button"
      disabled={busy}
      onClick={() => choose(o)}
      className={`inline-flex min-h-11 items-center gap-2 text-left text-[15.5px] font-semibold transition-colors disabled:opacity-50 ${
        picked === o ? "bg-ink text-on-ink" : "bg-[var(--quiet)] hover:bg-[color-mix(in_srgb,var(--foreground)_7%,var(--quiet))]"
      } ${wide ? "w-full rounded-2xl px-4 py-2" : "rounded-[22px] px-[18px] py-1.5"}`}
    >
      {picked === o && busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : picked === o ? <Check className="size-4" aria-hidden /> : null}
      {o}
    </button>
  );

  return (
    <div className={`space-y-2.5 ${compact ? "" : "pt-1"}`} role="group" aria-label={ask.question || "Answer"}>
      {ask.kind === "yes_no" && <div className="flex flex-wrap gap-2">{(ask.options.length ? ask.options : ["Yes", "No"]).map((o) => chip(o))}</div>}

      {ask.kind === "choice" && <div className="flex flex-wrap gap-2">{ask.options.map((o) => chip(o))}</div>}

      {ask.kind === "search" && (
        <div className="space-y-2">
          <label className="flex h-[50px] items-center gap-2.5 rounded-2xl bg-[var(--quiet)] px-4 focus-within:shadow-[inset_0_0_0_1.5px_var(--foreground)]">
            <Search className="size-[18px] text-muted" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${ask.options.length} options`} aria-label="Search the options" className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
          </label>
          <div className="grid gap-1.5 sm:grid-cols-2">{shown.map((o) => chip(o, true))}</div>
          {!shown.length && <p className="text-[15px] text-muted">No match. Choose Other to type it.</p>}
        </div>
      )}

      {ask.kind === "date" && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (date) choose(date);
          }}
        >
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date" className="!w-auto" />
          <Button size="lg" type="submit" disabled={!date || busy}>
            Save
          </Button>
        </form>
      )}

      {ask.essay && <Story busy={busy} onAnswer={choose} />}

      {other && !ask.essay && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) choose(text.trim());
          }}
        >
          <Input autoFocus={ask.kind !== "text"} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your answer" aria-label="Your answer" className="min-w-0 flex-1" />
          <Button size="lg" type="submit" disabled={!text.trim() || busy}>
            Save
          </Button>
        </form>
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
        {ask.kind !== "text" && !other && (
          <button type="button" onClick={() => setOther(true)} className="min-h-9 font-medium text-muted underline decoration-current/30 underline-offset-4 hover:text-foreground">
            Other…
          </button>
        )}
        {portal && (
          <button type="button" disabled={busy} onClick={() => choose(null)} className="min-h-9 font-medium text-muted underline decoration-current/30 underline-offset-4 hover:text-foreground disabled:opacity-50">
            {ask.essay ? "Skip this one" : <>Doesn&apos;t apply to me</>}
          </button>
        )}
      </div>
    </div>
  );
}

// an answer an essay is written from: room for a few lines, typed or spoken
function Story({ busy, onAnswer }: { busy?: boolean; onAnswer: (answer: string) => void }) {
  const [text, setText] = useState("");
  const { can, listening, toggle } = useDictation((said) => setText((x) => `${x} ${said}`.trim()), true);
  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onAnswer(text.trim());
      }}
    >
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={2000} placeholder="What happened, in your own words. A few lines is enough" aria-label="Your answer" className="resize-y" />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="lg" disabled={!text.trim() || busy}>
          {busy ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : null}
          Save
        </Button>
        {can && (
          <Button type="button" size="lg" variant={listening ? "danger" : "secondary"} onClick={toggle} aria-pressed={listening}>
            <Mic className="size-5" aria-hidden />
            {listening ? "Listening. Tap to stop" : "Say it instead"}
          </Button>
        )}
      </div>
    </form>
  );
}
