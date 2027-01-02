"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import * as Popover from "@radix-ui/react-popover";
import { ArrowUp, ChevronRight, Mic, Square, SquarePen, Volume2 } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { AskControls } from "@/components/questions/ask-controls";
import type { Ask } from "@/lib/ask";
import { Field, Select } from "@/components/ui/field";
import { softClass, ThingPic } from "@/components/ui/soft";
import { SwitchRow } from "@/components/ui/switch";
import { bigOf, type Thing } from "@/lib/look-art";
import { QuickCards } from "@/components/chat/quick-cards";
import { ReportAnswer } from "@/components/chat/report-answer";

type Turn = { role: "agent" | "user"; content: string; ask?: Ask | null };
type Phase = "idle" | "listening" | "thinking" | "speaking";

// minimal typing for the web speech api (not in the ts dom lib everywhere)
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function getRecognition(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function load<T extends string>(key: string, fallback: T): T {
  try {
    return (localStorage.getItem(key) as T) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}

// best-sounding english voices first; browsers ship very different sets
function rankVoice(v: SpeechSynthesisVoice) {
  const n = v.name.toLowerCase();
  let s = 0;
  if (!v.lang.toLowerCase().startsWith("en")) return -100;
  if (/natural|neural|online/.test(n)) s += 50;
  if (/google/.test(n)) s += 30;
  if (/premium|enhanced/.test(n)) s += 25;
  if (/samantha|aria|jenny|guy|daniel|serena/.test(n)) s += 10;
  if (/en-ng|nigeria/.test(v.lang.toLowerCase() + n)) s += 5;
  if (v.localService === false) s += 5;
  return s;
}

const LANGS = [
  ["en-NG", "English (Nigeria)"],
  ["en-US", "English (US)"],
  ["en-GB", "English (UK)"],
] as const;

// fills the chat panel (components/chat/chat-dock)
export function Interview({
  initialSessionId,
  initialTurns,
  kickoff = false,
  say: firstMessage = null,
  onTurn,
  onLeave,
}: {
  initialSessionId: string | null;
  initialTurns: Turn[];
  kickoff?: boolean; // opened with a message to send, or because a form's questions are waiting (shown as cards)
  say?: string | null; // a message the applicant typed elsewhere (the home page box): sent straight away
  onTurn?: () => void;
  onLeave?: () => void; // they went to another page from here: the panel over it closes
}) {
  const [sessionId, setSessionId] = useState(initialSessionId);
  const [turns, setTurns] = useState<Turn[]>(initialTurns);
  // set when the conversation wraps up: the agents have started, and this is where the applicant goes next
  const [done, setDone] = useState<{ next: string | null } | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [interim, setInterim] = useState("");
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState("");
  const [paused, setPaused] = useState(false); // the agents are out on our side: the profile can still be filled in by hand
  const [voiceOk, setVoiceOk] = useState(false);
  const [speak, setSpeak] = useState(true);
  const [handsFree, setHandsFree] = useState(true);
  const [lang, setLang] = useState("en-NG");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState("");
  const [pauseMs, setPauseMs] = useState(3000);

  const recRef = useRef<Recognition | null>(null);
  const finalRef = useRef("");
  const interimRef = useRef("");
  // refs so callbacks created once (speech events) always see current values
  const settings = useRef({ speak, handsFree, lang, voiceName, voiceOk, voices, pauseMs });
  settings.current = { speak, handsFree, lang, voiceName, voiceOk, voices, pauseMs };
  const sendRef = useRef<(text: string | null, viaVoice: boolean) => Promise<void>>(async () => {});
  const bottom = useRef<HTMLDivElement>(null);
  // the quick cards (lib/cards): form questions answered with a tap, no AI. shown on the start screen, and on demand
  // (or when a school's form is waiting) below a conversation
  const [showCards, setShowCards] = useState(false);
  const [cardsLeft, setCardsLeft] = useState(0);
  useEffect(() => {
    void fetch("/api/questions/next", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { left?: number } | null) => j && setCardsLeft(j.left ?? 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setVoiceOk(!!getRecognition());
    setSpeak(load("am.speak", "1") === "1");
    setHandsFree(load("am.handsfree", "1") === "1");
    setLang(load("am.lang", "en-NG"));
    setVoiceName(load("am.voice", ""));
    setPauseMs(parseInt(load("am.pause", "3000"), 10) || 3000);
    const synth = window.speechSynthesis;
    if (!synth) return;
    const refresh = () => {
      const list = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en")).sort((a, b) => rankVoice(b) - rankVoice(a));
      setVoices(list);
    };
    refresh();
    synth.addEventListener?.("voiceschanged", refresh);
    return () => synth.removeEventListener?.("voiceschanged", refresh);
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [turns, phase, interim]);

  // ---- listening ----------------------------------------------------------
  // we never let the browser decide when you're done: recognition runs continuously and
  // we send only after YOUR chosen pause length with no new words (or when you tap).
  // browsers end long sessions on their own; we quietly restart and keep what you said.
  const wantRef = useRef(false);
  const silenceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idleRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = () => {
    if (silenceRef.current) clearTimeout(silenceRef.current);
    if (idleRef.current) clearTimeout(idleRef.current);
    silenceRef.current = idleRef.current = null;
  };

  const finish = useCallback((send: boolean) => {
    wantRef.current = false;
    clearTimers();
    const text = (finalRef.current + " " + interimRef.current).replace(/\s+/g, " ").trim();
    finalRef.current = "";
    interimRef.current = "";
    setInterim("");
    try {
      recRef.current?.stop();
    } catch {}
    recRef.current = null;
    if (send && text) void sendRef.current(text, true);
    else setPhase((p) => (p === "listening" ? "idle" : p));
  }, []);

  const armSilence = useCallback(() => {
    if (!settings.current.handsFree) return;
    if (silenceRef.current) clearTimeout(silenceRef.current);
    silenceRef.current = setTimeout(() => finish(true), settings.current.pauseMs);
  }, [finish]);

  const startListening = useCallback(
    (fresh = true) => {
      const Ctor = getRecognition();
      if (!Ctor) return;
      window.speechSynthesis?.cancel();
      try {
        recRef.current?.abort();
      } catch {}
      const rec = new Ctor();
      rec.lang = settings.current.lang;
      rec.interimResults = true;
      rec.continuous = true;
      if (fresh) {
        finalRef.current = "";
        interimRef.current = "";
        setInterim("");
        // nobody spoke for a long while: stop listening rather than hold the mic forever
        if (idleRef.current) clearTimeout(idleRef.current);
        idleRef.current = setTimeout(() => {
          if (!(finalRef.current + interimRef.current).trim()) finish(false);
        }, 45_000);
      }
      wantRef.current = true;
      rec.onresult = (e) => {
        let live = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalRef.current += r[0].transcript + " ";
          else live += r[0].transcript;
        }
        interimRef.current = live;
        setInterim((finalRef.current + live).trim());
        armSilence();
      };
      rec.onerror = (e) => {
        if (e.error === "language-not-supported" && settings.current.lang !== "en-US") {
          setLang("en-US");
          save("am.lang", "en-US");
          setErr("Your browser doesn't support that accent setting, so it switched to English (US). Tap the mic again.");
          wantRef.current = false;
        } else if (e.error === "not-allowed") {
          setErr("The microphone is blocked. Allow mic access for this site in your browser settings.");
          wantRef.current = false;
        } else if (e.error !== "aborted" && e.error !== "no-speech") {
          setErr(`Microphone problem: ${e.error}`);
        }
      };
      rec.onend = () => {
        if (recRef.current !== rec) return;
        if (wantRef.current) {
          // browser cut the session; keep the words and carry on
          finalRef.current += interimRef.current ? interimRef.current + " " : "";
          interimRef.current = "";
          startListening(false);
        } else {
          setPhase((p) => (p === "listening" ? "idle" : p));
        }
      };
      recRef.current = rec;
      setErr("");
      setPhase("listening");
      try {
        rec.start();
      } catch {
        setPhase("idle");
      }
    },
    [armSilence, finish],
  );

  function stopAndSend() {
    finish(true);
  }

  // ---- speaking -----------------------------------------------------------
  const say = useCallback(
    (text: string, then: () => void) => {
      const synth = window.speechSynthesis;
      if (!settings.current.speak || !synth) return then();
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const vs = settings.current.voices;
      const v = vs.find((x) => x.name === settings.current.voiceName) ?? vs[0];
      if (v) u.voice = v;
      u.rate = 1.02;
      u.onend = then;
      u.onerror = () => then();
      setPhase("speaking");
      synth.speak(u);
    },
    [],
  );

  // ---- turn ---------------------------------------------------------------
  const sessionRef = useRef(sessionId);
  sessionRef.current = sessionId;

  async function send(text: string | null, viaVoice: boolean) {
    setErr("");
    setPaused(false);
    if (text) setTurns((t) => [...t, { role: "user", content: text }]);
    setPhase("thinking");
    try {
      const res = await fetch("/api/interview/turn", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: sessionRef.current, text, viaVoice }),
      });
      const data = await res.json();
      setPaused(data.code === "resting");
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      setSessionId(data.sessionId);
      setTurns((t) => [...t, { role: "agent", content: data.reply, ask: data.ask ?? null }]);
      if (data.wrapUp) setDone({ next: data.next ?? null });
      onTurn?.();
      say(data.reply, () => {
        if (settings.current.handsFree && settings.current.voiceOk && !data.wrapUp) startListening(true);
        else setPhase("idle");
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setPhase("idle");
    }
  }

  sendRef.current = send;

  // a tap on an offered answer. a portal question is saved straight to the profile (no AI needed) and the next one
  // comes back at once; the AI's own choices go through the conversation as if typed.
  async function tap(ask: Ask, answer: string | null) {
    window.speechSynthesis?.cancel();
    finish(false);
    if (!ask.id) return void send(answer ?? "None of these", false);
    setErr("");
    setTurns((t) => [...t.map((x, i) => (i === t.length - 1 ? { ...x, ask: null } : x)), { role: "user", content: answer ?? "Doesn't apply to me" }]);
    setPhase("thinking");
    try {
      const res = await fetch("/api/questions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: ask.id, answer, sessionId: sessionRef.current }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? res.statusText);
      setTurns((t) => [...t, { role: "agent", content: data.reply, ask: data.next ?? null }]);
      onTurn?.();
      say(data.reply, () => setPhase("idle"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setPhase("idle");
    }
  }

  // opened with a message typed elsewhere: it goes straight to Ivyward AI. opened because a school's form is
  // waiting on answers: the questions come up as cards, with no AI call
  const kicked = useRef(false);
  useEffect(() => {
    if (!kickoff || kicked.current) return;
    kicked.current = true;
    if (firstMessage) void sendRef.current(firstMessage, false);
    else setShowCards(true);
  }, [kickoff, firstMessage]);

  function micTap() {
    if (phase === "listening") return stopAndSend();
    if (phase === "thinking") return;
    startListening(true); // also interrupts speech
  }

  const started = turns.length > 0;
  const toggle = (key: string, value: boolean, set: (b: boolean) => void) => {
    set(value);
    save(key, value ? "1" : "0");
    if (key === "am.speak" && !value) window.speechSynthesis?.cancel();
  };

  const status =
    phase === "listening"
      ? handsFree
        ? `Listening. It sends after a ${pauseMs / 1000} second pause. Tap to send now.`
        : "Listening. Tap to send."
      : phase === "speaking"
        ? "Speaking. Tap the microphone to stop it."
        : "";

  const ideas: { thing: Thing; title: string; detail: string; say: string }[] = [
    { thing: "calendar", title: "What should I do next?", detail: "Where you stand, and what needs you this week", say: "What should I do next on my applications?" },
    { thing: "book", title: "Work on my stories", detail: "The moments your essays are written from", say: "Let's work on my essay stories." },
  ];
  const tool = "grid size-11 place-items-center rounded-full bg-soft transition-colors hover:bg-soft-line/70 data-[state=open]:bg-soft-line/70";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center justify-between gap-3 pb-2.5 pl-5 pr-[62px] pt-3 sm:pl-6">
        <h2 className="truncate font-serif text-[26px] leading-[44px]">Ask Ivyward</h2>
        <div className="flex items-center gap-1.5">
          {started && (
            <button
              type="button"
              aria-label="New conversation"
              title="New conversation"
              className={tool}
              onClick={() => {
                finish(false);
                window.speechSynthesis?.cancel();
                setSessionId(null);
                setTurns([]);
                setShowCards(false);
                setPhase("idle");
              }}
            >
              <SquarePen className="size-5" aria-hidden />
            </button>
          )}
          <Popover.Root>
            <Popover.Trigger className={tool} aria-label="Voice settings" title="Voice settings">
              <Volume2 className="size-5" aria-hidden />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content align="end" sideOffset={8} collisionPadding={12} className="menu-pop pop z-[70] max-h-[var(--radix-popover-content-available-height)] w-[min(360px,calc(100vw-24px))] space-y-4 overflow-y-auto p-5 outline-none [--quiet:var(--soft)]">
                <div>
                  <SwitchRow title="Read answers aloud" on={speak} onChange={(v) => toggle("am.speak", v, setSpeak)} />
                  <SwitchRow title="Hands-free" detail="It listens again after it speaks" on={handsFree} onChange={(v) => toggle("am.handsfree", v, setHandsFree)} />
                </div>
                <Field label="Send after I pause for">
                  <Select
                    value={pauseMs}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      setPauseMs(v);
                      save("am.pause", String(v));
                    }}
                  >
                    {[2000, 3000, 4000, 6000, 8000].map((ms) => (
                      <option key={ms} value={ms}>
                        {ms / 1000} seconds
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="My accent">
                  <Select
                    value={lang}
                    onChange={(e) => {
                      setLang(e.target.value);
                      save("am.lang", e.target.value);
                    }}
                  >
                    {LANGS.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Its voice">
                  <Select
                    value={voiceName}
                    onChange={(e) => {
                      setVoiceName(e.target.value);
                      save("am.voice", e.target.value);
                    }}
                  >
                    <option value="">Best available</option>
                    {voices.map((v) => (
                      <option key={v.name} value={v.name}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </Select>
                </Field>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </div>
      </header>

      <section className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-5 pt-2 sm:px-6" aria-live="polite">
        {!started && (
          <>
            <div className="flex items-center justify-between gap-4 pb-1">
              <p className="max-w-[24ch] text-balance font-serif text-[32px] leading-[1.06]">What can we help you with?</p>
              <img src={bigOf("chat")} alt="" className="h-[104px] w-auto shrink-0" />
            </div>
            <QuickCards onAnswered={onTurn} onState={(x) => setCardsLeft(x.left)} />
            <div className={`px-4 ${softClass} [&>button:first-child_.line]:border-t-0`}>
              {ideas.map((i) => (
                <button key={i.title} type="button" disabled={phase === "thinking"} onClick={() => void send(i.say, false)} className="group flex w-full items-stretch gap-3.5 text-left disabled:opacity-50">
                  <span className="flex shrink-0 items-center">
                    <ThingPic thing={i.thing} />
                  </span>
                  <span className="line flex min-h-[72px] min-w-0 flex-1 items-center gap-3 border-t border-soft-line py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16.5px] font-semibold leading-[1.25] decoration-1 underline-offset-4 group-hover:underline">{i.title}</span>
                      <span className="mt-0.5 block text-[15px] leading-[1.35] text-muted">{i.detail}</span>
                    </span>
                    <ChevronRight className="size-[18px] shrink-0 text-muted" aria-hidden />
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
        <AnimatePresence initial={false}>
          {turns.map((t, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className={t.role === "user" ? "flex justify-end" : ""}>
              {t.role === "user" ? (
                <p className="max-w-[86%] whitespace-pre-wrap rounded-[22px] rounded-br-[6px] bg-ink px-[18px] py-3 text-[16.5px] leading-[1.45] text-on-ink [overflow-wrap:anywhere]">{t.content}</p>
              ) : (
                <>
                  <p className="w-fit max-w-[94%] whitespace-pre-wrap rounded-[22px] rounded-bl-[6px] bg-soft px-[18px] py-3 text-[16.5px] leading-[1.5] [overflow-wrap:anywhere]">{t.content}</p>
                  <ReportAnswer text={t.content} where="ask" />
                  {t.ask && i === turns.length - 1 && phase !== "thinking" && (
                    <div className="mt-2 [--quiet:var(--soft)]">
                      <AskControls ask={t.ask} onAnswer={(v) => void tap(t.ask!, v)} />
                    </div>
                  )}
                </>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        {interim && (
          <div className="flex justify-end">
            <p className="max-w-[86%] rounded-[22px] rounded-br-[6px] border-2 border-dashed border-soft-line px-4 py-2.5 text-[16.5px] leading-[1.45] text-muted">{interim}</p>
          </div>
        )}
        {phase === "thinking" && started && (
          <p className="flex w-fit gap-1.5 rounded-[22px] rounded-bl-[6px] bg-soft px-5 py-[18px]" role="status" aria-label="Thinking">
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-2 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </p>
        )}
        {started && showCards && phase !== "thinking" ? (
          <QuickCards
            onAnswered={onTurn}
            onState={(x) => {
              setCardsLeft(x.left);
              // the question comes after the chat has scrolled: bring its box and its button into view too
              setTimeout(() => bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 200);
            }}
          />
        ) : null}
        {started && !showCards && cardsLeft > 0 && phase === "idle" ? (
          <button type="button" onClick={() => setShowCards(true)} className={buttonClass("secondary", "md", "[--quiet:var(--soft)]")}>
            {cardsLeft === 1 ? "Answer 1 quick question for your forms" : `Answer ${cardsLeft} quick questions for your forms`}
          </button>
        ) : null}
        {done && (
          <div className={`p-5 ${softClass}`}>
            <p className="font-serif text-[24px] leading-[1.12]">Your agents are on it</p>
            <p className="mt-1.5 text-[16px] leading-[1.4] text-muted">
              {done.next ? "They're building your shortlist. One more thing: the contact and address details every application form asks for." : "They're building your shortlist. We'll tell you when it's ready."}
            </p>
            <a href={done.next ?? "/dashboard"} className={buttonClass("primary", "md", "mt-4")}>
              {done.next ? "Add your details" : "Go to Home"}
            </a>
          </div>
        )}
        <div ref={bottom} />
      </section>

      <footer className="px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-2 sm:px-5">
        {err && (
          <p className="mb-2.5 rounded-[20px] bg-stop/10 px-4 py-3 text-[15.5px] leading-[1.4]" role="alert">
            {err.charAt(0).toUpperCase() + err.slice(1)}
            {paused && (
              <>
                {" "}
                <Link href="/profile?tab=overview&fill=1#missing" onClick={onLeave} className="font-semibold underline underline-offset-4">
                  Fill in your profile yourself
                </Link>
              </>
            )}
            {/* what they said is already saved: this asks for the reply again without making them retype it */}
            {phase !== "thinking" && !/limit/i.test(err) && (
              <>
                {" "}
                <button type="button" className="tap font-semibold underline underline-offset-4" onClick={() => send(null, false)}>
                  Try again
                </button>
              </>
            )}
          </p>
        )}
        {status ? (
          <p className="mb-2 px-2 text-[15px] text-muted" role="status">
            {status}
          </p>
        ) : null}
        <form
          className="flex items-end gap-1.5 rounded-[28px] bg-soft p-1.5 focus-within:shadow-[inset_0_0_0_2px_var(--foreground)]"
          onSubmit={(e) => {
            e.preventDefault();
            const t = draft.trim();
            if (!t || phase === "thinking") return;
            finish(false);
            window.speechSynthesis?.cancel();
            setDraft("");
            void send(t, false);
          }}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                (e.currentTarget.form as HTMLFormElement).requestSubmit();
              }
            }}
            rows={1}
            aria-label="Your message"
            placeholder={started ? "Reply" : "Ask anything"}
            className="max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3.5 py-[10px] text-[16.5px] leading-[24px] outline-none field-sizing-content placeholder:text-muted"
          />
          {voiceOk && (
            <button
              type="button"
              onClick={micTap}
              disabled={phase === "thinking"}
              aria-label={phase === "listening" ? "Stop and send" : "Talk"}
              className={`relative grid size-11 shrink-0 place-items-center rounded-full transition disabled:opacity-40 ${phase === "listening" ? "bg-stop text-white" : "hover:bg-soft-line/70"}`}
            >
              {phase === "listening" && <span className="absolute inset-0 animate-ping rounded-full bg-stop/40" aria-hidden />}
              {phase === "listening" ? <Square className="relative size-4 fill-current" /> : <Mic className="size-[22px]" />}
            </button>
          )}
          <button disabled={phase === "thinking" || !draft.trim()} aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-on-ink transition disabled:opacity-30">
            <ArrowUp className="size-5" />
          </button>
        </form>
      </footer>
    </div>
  );
}
