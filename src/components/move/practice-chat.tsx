"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const sentence = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

// a mock interview (lib/practice): the interviewer's question, the applicant's answer (typed, or spoken where the
// browser can listen), and the coach's notes on each answer. the question can be read aloud
type Feedback = { good: string; improve: string; risk: string } | null;
type Turn = { q: string; a?: string; fb?: Feedback };

type Rec = { start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; lang: string; interimResults: boolean };

export function PracticeChat({ kind, applicationId, title }: { kind: "visa" | "school"; applicationId: string | null; title: string }) {
  const [session, setSession] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const rec = useRef<Rec | null>(null);
  const [canListen, setCanListen] = useState(false);
  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    setCanListen(!!(w.SpeechRecognition ?? w.webkitSpeechRecognition));
  }, []);

  const speak = (text: string) => {
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    } catch {}
  };

  async function next(a: string | null) {
    setBusy(true);
    const res = await fetch("/api/practice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sessionId: session, kind, applicationId, answer: a }) });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return toast.error(sentence(json.error ?? "Couldn't continue"));
    setSession(json.sessionId);
    setTurns((ts) => {
      const copy = [...ts];
      if (a && copy.length) copy[copy.length - 1] = { ...copy[copy.length - 1], a, fb: json.feedback };
      if (json.question) copy.push({ q: json.question });
      return copy;
    });
    if (json.done) setSummary(json.summary ?? "");
    setAnswer("");
  }

  function listen() {
    const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!R) return;
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new R();
    r.lang = "en-US";
    r.interimResults = false;
    r.onresult = (e) => setAnswer((x) => `${x} ${Array.from(e.results).map((res) => res[0].transcript).join(" ")}`.trim());
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }

  if (!turns.length)
    return (
      <div className="rounded-[30px] bg-soft p-6 md:p-9">
        <h2 className="max-w-[20ch] font-serif text-[30px] leading-[1.08] md:text-[38px]">{title}</h2>
        <ul className="mt-4 max-w-[52ch] space-y-2 text-[16.5px] leading-[1.45]">
          {["Seven questions, one at a time.", "After each answer, what worked and what to say more clearly.", "Answer as you would on the day, and only what's true."].map((x) => (
            <li key={x} className="flex gap-3">
              <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-muted" aria-hidden />
              {x}
            </li>
          ))}
        </ul>
        <Button className="mt-6" size="lg" disabled={busy} onClick={() => next(null)}>
          {busy ? "Getting the first question…" : "Start"}
        </Button>
      </div>
    );

  return (
    <div className="space-y-7">
      {turns.map((t, n) => (
        <div key={n} className="space-y-3">
          <div className="flex items-start gap-3 rounded-[26px] bg-soft p-5 [--quiet:var(--surface)]">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] text-muted">{kind === "visa" ? "The officer" : "The interviewer"}</p>
              <p className="mt-1 font-serif text-[23px] leading-[1.18] md:text-[26px]">{t.q}</p>
            </div>
            <button type="button" aria-label="Read the question aloud" className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--quiet)] transition-opacity hover:opacity-80" onClick={() => speak(t.q)}>
              <Volume2 className="size-5" aria-hidden />
            </button>
          </div>
          {t.a && <p className="ml-auto w-fit max-w-[88%] whitespace-pre-line rounded-[26px] rounded-br-[8px] bg-ink px-5 py-3.5 text-[16.5px] leading-[1.45] text-on-ink">{t.a}</p>}
          {t.fb && (
            <dl className="space-y-3 px-1 pt-1 text-[16px] leading-[1.45]">
              <Said title="What worked" text={t.fb.good} tone="text-go" />
              <Said title="Say it more clearly" text={t.fb.improve} />
              <Said title="Watch out" text={t.fb.risk} tone="text-signal" />
            </dl>
          )}
        </div>
      ))}
      {summary !== null ? (
        <div className="rounded-[30px] bg-[color-mix(in_oklab,var(--go)_9%,var(--background))] p-6 [--quiet:var(--surface)] md:p-8">
          <h2 className="font-serif text-[28px] leading-[1.08]">How it went</h2>
          <p className="mt-3 whitespace-pre-line text-[16.5px] leading-[1.5]">{summary}</p>
          <Button className="mt-5" variant="secondary" onClick={() => { setSession(null); setTurns([]); setSummary(null); }}>
            Practise again
          </Button>
        </div>
      ) : (
        <form
          className="rounded-[26px] bg-surface p-3 shadow-[inset_0_0_0_1.5px_var(--line)] focus-within:shadow-[inset_0_0_0_2px_var(--foreground)]"
          onSubmit={(e) => {
            e.preventDefault();
            if (answer.trim()) next(answer.trim());
          }}
        >
          <textarea rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} aria-label="Your answer" placeholder="Your answer" disabled={busy} className="field-sizing-content block min-h-[84px] w-full resize-none bg-transparent px-2.5 py-2 text-[17px] leading-[1.45] outline-none placeholder:text-muted" />
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Button disabled={busy || !answer.trim()}>{busy ? "Listening…" : "Answer"}</Button>
            {canListen && (
              <Button type="button" variant={listening ? "signal" : "secondary"} onClick={listen}>
                <Mic className="size-[18px]" aria-hidden /> {listening ? "Stop" : "Speak"}
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

function Said({ title, text, tone = "" }: { title: string; text: string; tone?: string }) {
  if (!text) return null;
  return (
    <div>
      <dt className={`font-semibold ${tone}`}>{title}</dt>
      <dd>{text}</dd>
    </div>
  );
}
