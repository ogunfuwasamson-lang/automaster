"use client";
import { useEffect, useState } from "react";
import { Check, Copy, LoaderCircle, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Mark } from "@/components/wordmark";
import { IVYWARD_WHATSAPP } from "@/lib/whatsapp-rules";

export type WaState = {
  status: "off" | "pending" | "active" | "stopped";
  code?: string;
  link?: string;
  phone?: string;
  linked?: boolean;
  canMessage?: boolean;
  sent?: { to: string; at: string; failed?: string };
};

// linked once: a number that later replied STOP stays linked (their opt-out is respected, not asked again)
export const isLinked = (s: WaState) => s.status === "active" || !!s.linked;
const NUMBER = `+${IVYWARD_WHATSAPP.slice(0, 3)} ${IVYWARD_WHATSAPP.slice(3, 6)} ${IVYWARD_WHATSAPP.slice(6, 9)} ${IVYWARD_WHATSAPP.slice(9)}`;
const WA = "#128C7E";

// setup's WhatsApp step (it can be skipped: founder, 23 dec 2026), as the three things
// that happen in order: they agree (an explicit opt-in, as Meta requires), connect, and it's linked. connecting: they
// type their number and Ivyward messages them first, with a Connect button (founder, 30 nov 2026: 50 of 132 never
// sent their code); sending the code from their own WhatsApp still works, below it. the page checks every 3 seconds
// until the number is linked.
export function LinkWhatsApp({ state, onChange }: { state: WaState; onChange: (s: WaState) => void }) {
  const [busy, setBusy] = useState(false);
  const linked = isLinked(state);
  const pending = !linked && state.status === "pending" && !!state.code;
  const at = linked ? 3 : pending ? 2 : 1;
  const failedRef = state.sent?.failed;
  const [number, setNumber] = useState("");
  const [editing, setEditing] = useState(false);
  const waiting = !!state.sent && !state.sent.failed && !editing;

  useEffect(() => {
    if (!pending) return;
    let tries = 0;
    const t = setInterval(async () => {
      if (document.hidden) return;
      if (++tries > 200) return clearInterval(t); // ten minutes
      const next = (await fetch("/api/whatsapp")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)) as WaState | null;
      if (next && (next.status !== "pending" || next.sent?.failed !== failedRef)) onChange(next);
    }, 3000);
    return () => clearInterval(t);
  }, [pending, onChange, failedRef]);

  async function call(method: "GET" | "POST") {
    setBusy(true);
    try {
      const res = await fetch("/api/whatsapp", { method, headers: { "content-type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify({ action: "on", consent: true }) } : {}) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Something went wrong");
      onChange(json as WaState);
      if (method === "GET" && json.status === "pending") toast("Not here yet. Send the code from WhatsApp, then check again.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Ivyward sends the Connect message to the number they typed
  async function sendTo(e?: React.FormEvent) {
    e?.preventDefault();
    if (!number.trim()) return toast("Type your WhatsApp number first");
    setBusy(true);
    try {
      const res = await fetch("/api/whatsapp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "send", phone: number }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Something went wrong");
      setEditing(false);
      onChange(json as WaState);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(state.code ?? "");
      toast.success("Code copied");
    } catch {
      toast("Select the code and copy it");
    }
  }

  const quiet = "inline-flex min-h-11 items-center text-[16px] font-semibold text-muted hover:text-foreground disabled:opacity-50";
  return (
    <ol className="space-y-3" aria-label="Link your WhatsApp in three steps">
      <Row n={1} at={at} title="Agree to messages" doneText="Agreed. Reply STOP at any time to end them.">
        <p className="max-w-[56ch] text-[16.5px] leading-[1.45]">I agree to get messages from Ivyward on WhatsApp about my applications. I can stop them any time by replying STOP.</p>
        <Button size="lg" className="mt-5" disabled={busy} onClick={() => call("POST")}>
          {busy ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : null}
          I agree
        </Button>
      </Row>

      <Row n={2} at={at} title={state.canMessage ? "Your number" : "Send your code"} doneText={state.phone ? `Linked: ${state.phone}` : "Linked"}>
        {state.canMessage ? (
          <>
            {waiting ? (
              <div>
                <p className="max-w-[52ch] text-[17px] leading-[1.45]">
                  Open WhatsApp on your phone. We sent a message to <span className="whitespace-nowrap font-semibold">{state.sent!.to}</span>. Tap <span className="font-semibold">Connect</span> in it.
                </p>
                <p className="mt-3 flex items-center gap-2.5 text-[16px] text-muted" role="status">
                  <LoaderCircle className="size-5 shrink-0 animate-spin" aria-hidden /> Waiting for your tap
                </p>
                <button type="button" onClick={() => setEditing(true)} className={`mt-2 ${quiet}`}>
                  Wrong number? Change it
                </button>
              </div>
            ) : (
              <form onSubmit={sendTo} className="max-w-[520px]">
                <label htmlFor="wa-number" className="sr-only">
                  Your WhatsApp number
                </label>
                {state.sent?.failed && !editing ? (
                  <p role="alert" className="mb-2 text-[16px] text-stop">
                    {state.sent.failed}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Input id="wa-number" type="tel" inputMode="tel" autoComplete="tel" placeholder="+234 803 123 4567" value={number} onChange={(e) => setNumber(e.target.value)} className="!h-[52px] !w-auto min-w-0 flex-1 basis-56 tabular-nums" />
                  <button type="submit" disabled={busy} style={{ backgroundColor: WA }} className={green}>
                    {busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <MessageCircle className="size-5" aria-hidden />}
                    Message me
                  </button>
                </div>
                <p className="mt-3 text-[16px] leading-[1.45] text-muted">We send this number one message. Tap Connect in it and you&apos;re done.</p>
              </form>
            )}
            <details className="mt-4 max-w-[520px]">
              <summary className={`cursor-pointer list-none ${quiet} [&::-webkit-details-marker]:hidden`}>Or send a code from your WhatsApp</summary>
              <div className="mt-3">
                <SendCode state={state} busy={busy} copy={copy} check={() => call("GET")} />
              </div>
            </details>
          </>
        ) : (
          <SendCode state={state} busy={busy} copy={copy} check={() => call("GET")} waitingLine />
        )}
      </Row>

      <Row n={3} at={at} title="Linked" doneText={state.status === "active" ? "Your welcome message and your shortlist are waiting in WhatsApp." : "You turned the messages off. Turn them back on in Settings."} last>
        {null}
      </Row>
    </ol>
  );
}

const green = "inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-full px-6 text-[17px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60";

// the way that always works: their code, sent from their own WhatsApp (the wa.me link types it for them)
function SendCode({ state, busy, copy, check, waitingLine = false }: { state: WaState; busy: boolean; copy: () => void; check: () => void; waitingLine?: boolean }) {
  return (
    <>
      <button type="button" onClick={copy} aria-label={`Copy the code ${state.code}`} className="flex w-full max-w-[420px] items-center justify-between gap-4 rounded-[22px] bg-[var(--quiet)] px-5 py-4 text-left">
        <span className="font-serif text-[36px] leading-none tracking-[0.06em]">{state.code}</span>
        <Copy className="size-5 text-muted" aria-hidden />
      </button>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <a href={state.link} target="_blank" rel="noopener noreferrer" style={{ backgroundColor: WA }} className={green}>
          <MessageCircle className="size-5" aria-hidden /> Open WhatsApp
        </a>
        <Button type="button" variant="secondary" size="lg" disabled={busy} onClick={check}>
          I&apos;ve sent it
        </Button>
      </div>
      <p className="mt-3 max-w-[52ch] text-[16px] leading-[1.45] text-muted">
        WhatsApp opens with the message typed. Press send. On a computer, send <span className="whitespace-nowrap font-semibold text-foreground">{state.code}</span> to <span className="whitespace-nowrap font-semibold text-foreground">{NUMBER}</span> from your phone.
      </p>
      {waitingLine ? (
        <p className="mt-3 flex items-center gap-2.5 text-[16px] text-muted" role="status">
          <LoaderCircle className="size-5 shrink-0 animate-spin" aria-hidden /> Waiting for your message
        </p>
      ) : null}
    </>
  );
}

// one of the three: done ones fold to a line, the current one opens with its action, later ones wait dimmed
function Row({ n, at, title, doneText, last = false, children }: { n: number; at: number; title: string; doneText: string; last?: boolean; children: React.ReactNode }) {
  const done = n < at || (last && at === 3);
  const now = n === at && !done;
  return (
    <li className={`flex gap-4 rounded-[26px] p-5 md:gap-5 md:p-7 ${now || done ? "bg-soft [--quiet:var(--surface)]" : "opacity-50"}`} aria-current={now ? "step" : undefined}>
      <span className={`grid size-11 shrink-0 place-items-center rounded-full ${done ? "bg-go text-white dark:text-neutral-950" : now ? "text-white" : "border-2 border-soft-line"}`} style={now ? { backgroundColor: WA } : undefined} aria-hidden>
        {done ? <Check className="size-5" strokeWidth={3} /> : <span className="font-serif text-[22px] leading-none">{n}</span>}
      </span>
      <div className="min-w-0 flex-1 pt-1.5">
        <p className="text-[19px] font-[650] leading-[1.25]">
          {title}
          {done ? <span className="sr-only"> (done)</span> : null}
        </p>
        {done ? <p className="mt-1 text-[16px] leading-[1.4] text-muted">{doneText}</p> : now ? <div className="mt-3.5">{children}</div> : null}
      </div>
    </li>
  );
}

// what the messages look like: an example conversation, so the ask comes with its reason
export function WhatsAppPreview({ className = "" }: { className?: string }) {
  return (
    <figure className={`overflow-hidden rounded-[28px] bg-soft ${className}`}>
      <div className="flex items-center gap-3 px-5 py-4 text-white" style={{ backgroundColor: "#075E54" }}>
        <span className="grid size-10 place-items-center rounded-full bg-white">
          <Mark className="size-6" />
        </span>
        <span className="text-[17px] font-semibold">Ivyward</span>
      </div>
      <div className="space-y-2.5 bg-[#efeae2] px-4 py-5 text-[15px] leading-[1.35] text-[#111b21] dark:bg-[#0b141a] dark:text-[#e9edef]">
        <Bubble from="them" time="09:12">
          Hi Ada, your application to the University of Toronto is ready to sign. It closes on 15 January.
          <span className="mt-2 block border-t border-black/10 pt-2 text-center font-semibold text-[#027eb5] dark:border-white/10 dark:text-[#53bdeb]">Open the application</span>
        </Bubble>
        <Bubble from="me" time="09:20">
          Can I still add my IELTS score?
        </Bubble>
        <Bubble from="them" time="09:20">
          Yes. Send the report here and your agents add it before you sign.
        </Bubble>
      </div>
      <figcaption className="px-5 py-3.5 text-[15px] leading-[1.4] text-muted">An example. One message a week at most, unless a date is close.</figcaption>
    </figure>
  );
}

function Bubble({ from, time, children }: { from: "me" | "them"; time: string; children: React.ReactNode }) {
  const me = from === "me";
  return (
    <div className={`flex ${me ? "justify-end" : "justify-start"}`}>
      <p className={`max-w-[88%] rounded-[14px] px-3 py-2 shadow-[0_1px_0.5px_rgb(0_0_0/0.13)] ${me ? "rounded-tr-[4px] bg-[#d9fdd3] dark:bg-[#005c4b]" : "rounded-tl-[4px] bg-white dark:bg-[#202c33]"}`}>
        {children}
        <span className="float-right ml-2 mt-1.5 text-[12px] leading-none text-black/55 dark:text-white/60">{time}</span>
      </p>
    </div>
  );
}
