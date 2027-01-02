"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Textarea } from "@/components/ui/field";
import { Panel } from "@/components/ui/page";
import { Switch } from "@/components/ui/switch";

async function post(url: string, body: Record<string, unknown>) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong");
  return json;
}

// "is this a scam?": paste an email, a letter or a listing (lib/scam-server), and scam shield for the inbox
export function ScamCheck({ shieldOn, gmail }: { shieldOn: boolean; gmail: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"email" | "letter" | "listing">("email");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<{ verdict: string; why: string; advice: string; signals: string[] } | null>(null);
  const [on, setOn] = useState(shieldOn);
  return (
    <div className="space-y-4">
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setR(null);
          try {
            setR(await post("/api/scam-check", { text, kind }));
          } catch (x) {
            toast.error(x instanceof Error ? x.message : "Couldn't check it");
          }
          setBusy(false);
        }}
      >
        <div className="flex flex-wrap gap-2" role="group" aria-label="What it is">
          {([["email", "An email"], ["letter", "A letter"], ["listing", "A room or flat"]] as const).map(([k, label]) => (
            <Chip key={k} on={kind === k} onClick={() => setKind(k)}>
              {label}
            </Chip>
          ))}
        </div>
        <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label="What it says" placeholder="Paste it here, with the sender's address if it's an email" />
        <Button disabled={busy || text.trim().length < 40}>{busy ? "Checking…" : "Check it"}</Button>
      </form>
      {r && (
        <Panel tone={r.verdict === "likely_scam" ? "stop" : r.verdict === "suspicious" ? "signal" : "go"} className="p-5 text-[16px] leading-[1.45]">
          <p className="font-serif text-[24px] leading-[1.1]">{r.verdict === "likely_scam" ? "This looks like a scam" : r.verdict === "suspicious" ? "Be careful with this one" : "Nothing alarming in it"}</p>
          <p className="mt-2">{r.why}</p>
          <p className="mt-1.5">{r.advice}</p>
        </Panel>
      )}
      <div className="flex items-center gap-4 border-t border-line pt-4">
        <p className="min-w-0 flex-1 text-[16px] leading-[1.4]">
          <span className="block font-semibold">Scam shield</span>
          <span className="text-muted">{gmail ? "Your agents check emails about money, visas and rooms from people who aren't your schools, and warn you." : "Link your Gmail in Settings, and your agents check your emails for scams too."}</span>
        </p>
        {gmail && (
          <Switch
            label="Scam shield"
            on={on}
            onChange={async (next) => {
              setOn(next);
              try {
                await post("/api/move", { action: "scam_shield", on: next });
                toast.success(next ? "Scam shield is on" : "Scam shield is off");
                router.refresh();
              } catch (e) {
                setOn(!next);
                toast.error(e instanceof Error ? e.message : "Couldn't change it");
              }
            }}
          />
        )}
      </div>
    </div>
  );
}

// a progress page for family or a sponsor (/p/<token>): progress only, nothing private, switched off any time
export function ShareProgress({ token, site }: { token: string | null; site: string }) {
  const router = useRouter();
  const [t, setT] = useState(token);
  const url = t ? `${site}/p/${t}` : null;
  return (
    <div className="space-y-4">
      <p className="text-[16px] leading-[1.45]">One page with your school, the dates and the steps you&apos;ve done. No emails, papers or amounts of money.</p>
      {url ? (
        <>
          <div className="flex items-center gap-1.5 rounded-full bg-soft p-1.5 pl-5 [--quiet:var(--surface)]">
            <input readOnly value={url.replace(/^https?:\/\//, "")} aria-label="Your link" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" onFocus={(e) => e.currentTarget.select()} />
            <Button onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied"), () => toast.error("Couldn't copy"))}>
              <Copy className="size-[18px]" aria-hidden /> Copy
            </Button>
          </div>
          <Button
            variant="secondary"
            onClick={async () => {
              await post("/api/move", { action: "progress_link", make: false }).catch(() => null);
              setT(null);
              router.refresh();
            }}
          >
            Turn the link off
          </Button>
        </>
      ) : (
        <Button
          size="lg"
          className="w-full"
          onClick={async () => {
            const j = await post("/api/move", { action: "progress_link", make: true }).catch(() => null);
            if (j?.token) setT(j.token);
          }}
        >
          Make a link
        </Button>
      )}
    </div>
  );
}

export function SaveEvent({ pickId }: { pickId: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      disabled={done}
      className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full bg-[var(--quiet)] px-4 text-[15px] font-semibold transition-opacity hover:opacity-75 disabled:text-go disabled:opacity-100"
      onClick={async () => {
        try {
          await post("/api/move", { action: "save_event", pickId });
          setDone(true);
          toast.success("Added to your calendar");
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Couldn't add it");
        }
      }}
    >
      {done ? <Check className="size-[17px]" strokeWidth={2.6} aria-hidden /> : <CalendarPlus className="size-[17px]" aria-hidden />}
      {done ? "It's in" : "Add it"}
    </button>
  );
}

// drafts the applicant asks for: a deposit waiver, or deferring to the next intake (each waits for them to send)
export function DraftButton({ kind, label, reason }: { kind: "deposit_waiver" | "deferral"; label: string; reason?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await post("/api/move", { action: "draft", kind, ...(reason ? { reason } : {}) });
          toast.success("Your agents are writing it. It waits for you in Messages");
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Couldn't start it");
        }
        setBusy(false);
      }}
    >
      {label}
    </Button>
  );
}
