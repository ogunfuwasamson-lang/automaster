"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";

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
    if (!res.ok) return toast.error(json.error ?? "Couldn't continue");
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

  if (!turns.length && !busy)
    return (
      <div className="rounded-2xl border border-line p-5 text-[14px] leading-relaxed">
        <p className="font-serif text-[20px]">{title}</p>
        <p className="mt-1 text-muted">Seven questions, one at a time, like the real thing. After each answer a coach tells you what worked and what to say more clearly. Answer as you would on the day: never anything untrue.</p>
        <Button className="mt-4" onClick={() => next(null)}>
          Start the interview
        </Button>
      </div>
    );

  return (
    <div className="space-y-4">
      {turns.map((t, n) => (
        <div key={n} className="space-y-2">
          <div className="flex items-start gap-2 rounded-2xl bg-neutral-100 p-3.5 text-[14px] leading-relaxed dark:bg-neutral-800">
            <span className="min-w-0 flex-1">
              <span className="block text-[11.5px] font-semibold uppercase tracking-wide text-muted">{kind === "visa" ? "Officer" : "Interviewer"}</span>
              {t.q}
            </span>
            <button type="button" aria-label="Read the question aloud" className="rounded-md p-1 text-muted hover:text-foreground" onClick={() => speak(t.q)}>
              <Volume2 className="size-4" aria-hidden />
            </button>
          </div>
          {t.a && <p className="ml-6 rounded-2xl border border-line p-3.5 text-[14px] leading-relaxed">{t.a}</p>}
          {t.fb && (
            <div className="ml-6 space-y-1 text-[13px] leading-relaxed">
              {t.fb.good && <p className="text-go">Worked: {t.fb.good}</p>}
              {t.fb.improve && <p>Say more clearly: {t.fb.improve}</p>}
              {t.fb.risk && <p className="text-signal">Watch out: {t.fb.risk}</p>}
            </div>
          )}
        </div>
      ))}
      {summary !== null ? (
        <div className="rounded-2xl border border-go/30 p-4 text-[14px] leading-relaxed">
          <p className="font-semibold">How it went</p>
          <p className="mt-1 whitespace-pre-line">{summary}</p>
          <Button className="mt-3" size="sm" variant="secondary" onClick={() => { setSession(null); setTurns([]); setSummary(null); }}>
            Practise again
          </Button>
        </div>
      ) : (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (answer.trim()) next(answer.trim());
          }}
        >
          <Textarea rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Your answer" disabled={busy} />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={busy || !answer.trim()}>
              {busy ? "Listening to your answer…" : "Answer"}
            </Button>
            {canListen && (
              <Button size="sm" type="button" variant={listening ? "signal" : "secondary"} onClick={listen}>
                <Mic className="size-3.5" aria-hidden /> {listening ? "Stop" : "Speak instead"}
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
