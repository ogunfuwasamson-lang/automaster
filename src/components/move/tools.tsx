"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Copy, Link2, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/field";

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
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-line p-4">
        <span className="min-w-0 flex-1 text-[13.5px] leading-relaxed">
          <span className="flex items-center gap-1.5 font-semibold">
            {on ? <ShieldCheck className="size-4 text-go" aria-hidden /> : <ShieldAlert className="size-4 text-muted" aria-hidden />}
            Scam shield {on ? "is on" : "is off"}
          </span>
          <span className="text-muted">
            {gmail ? "When it's on, your agents check emails about scholarships, admissions, visas and housing from senders that aren't your schools, and warn you about scams. Nothing is ever replied to." : "Connect your email in Settings and your agents can check incoming emails for scams too."}
          </span>
        </span>
        {gmail && (
          <Button
            size="sm"
            variant={on ? "secondary" : "primary"}
            onClick={async () => {
              try {
                await post("/api/move", { action: "scam_shield", on: !on });
                setOn(!on);
                toast.success(on ? "Scam shield off" : "Scam shield on");
                router.refresh();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Couldn't change it");
              }
            }}
          >
            {on ? "Turn off" : "Turn on"}
          </Button>
        )}
      </div>
      <form
        className="space-y-2"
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
        <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
          <span className="font-semibold">Not sure about something?</span>
          <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="h-8 w-auto">
            <option value="email">An email</option>
            <option value="letter">A letter</option>
            <option value="listing">A housing listing</option>
          </Select>
        </div>
        <Textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste it here, with the sender's address if it's an email." />
        <Button size="sm" disabled={busy || text.trim().length < 40}>
          {busy ? "Checking…" : "Check it"}
        </Button>
      </form>
      {r && (
        <div className={`rounded-2xl border p-4 text-[13.5px] leading-relaxed ${r.verdict === "likely_scam" ? "border-stop/40" : r.verdict === "suspicious" ? "border-signal/40" : "border-go/30"}`}>
          <p className={`font-semibold ${r.verdict === "likely_scam" ? "text-stop" : r.verdict === "suspicious" ? "text-signal" : "text-go"}`}>{r.verdict === "likely_scam" ? "This looks like a scam" : r.verdict === "suspicious" ? "Be careful with this one" : "Nothing alarming found"}</p>
          <p className="mt-1">{r.why}</p>
          <p className="mt-1 text-muted">{r.advice}</p>
        </div>
      )}
    </div>
  );
}

// a progress page for family or a sponsor (/p/<token>): progress only, nothing private, switched off any time
export function ShareProgress({ token, site }: { token: string | null; site: string }) {
  const router = useRouter();
  const [t, setT] = useState(token);
  const url = t ? `${site}/p/${t}` : null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line p-4 text-[13.5px]">
      <Link2 className="size-4 text-muted" aria-hidden />
      <span className="min-w-0 flex-1 leading-relaxed">
        <span className="block font-semibold">Keep your family or sponsor in the loop</span>
        <span className="text-muted">A page that shows how far your move has come: your school, the dates and the steps done. No emails, documents or amounts.</span>
        {url && <span className="mt-1 block break-all font-mono text-[12px]">{url}</span>}
      </span>
      {url ? (
        <span className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied"), () => toast.error("Couldn't copy"))}>
            <Copy className="size-3.5" aria-hidden /> Copy
          </Button>
          <Button size="sm" variant="ghost" onClick={async () => { await post("/api/move", { action: "progress_link", make: false }).catch(() => null); setT(null); router.refresh(); }}>
            Switch off
          </Button>
        </span>
      ) : (
        <Button size="sm" onClick={async () => { const j = await post("/api/move", { action: "progress_link", make: true }).catch(() => null); if (j?.token) setT(j.token); }}>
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
      className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand underline-offset-2 hover:underline disabled:text-go disabled:no-underline"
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
      <CalendarPlus className="size-3.5" aria-hidden />
      {done ? "In your calendar" : "Add to my calendar"}
    </button>
  );
}

// drafts the applicant asks for: a deposit waiver, or deferring to the next intake (each waits for them to send)
export function DraftButton({ kind, label, reason }: { kind: "deposit_waiver" | "deferral"; label: string; reason?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await post("/api/move", { action: "draft", kind, ...(reason ? { reason } : {}) });
          toast.success("Drafting it. It'll wait for you in Messages.");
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
