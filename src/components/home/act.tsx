"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { Decision } from "@/lib/app/decide";
import { SharpenCard } from "@/components/profile/sharpen-card";

// what can be done on the home page itself: start an application, wake the agents, answer a question

async function post(url: string, body?: object): Promise<{ note?: string }> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const j = (await r.json().catch(() => ({}))) as { error?: string; note?: string };
  if (!r.ok) throw new Error(j.error ?? "That didn't work. Try again in a minute.");
  return j;
}
const sorry = (e: unknown) => toast.error(e instanceof Error ? e.message.charAt(0).toUpperCase() + e.message.slice(1) : "That didn't work. Try again in a minute.");

export function StartButton({ applicationId, label, className }: { applicationId: string; label: string; className: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      aria-busy={busy}
      className={`${className} disabled:opacity-70`}
      onClick={async () => {
        setBusy(true);
        try {
          await post(`/api/applications/${applicationId}/prepare`);
          toast.success("Started. Your agents have it now");
          router.push(`/applications/${applicationId}`);
        } catch (e) {
          sorry(e);
          setBusy(false);
        }
      }}
    >
      {busy ? "Starting…" : label}
    </button>
  );
}

export function WakeButton({ label, className }: { label: string; className: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      aria-busy={busy}
      className={`${className} disabled:opacity-70`}
      onClick={async () => {
        setBusy(true);
        try {
          await post("/api/controls", { action: "resume" });
          toast.success("They're picking up where they left off");
          router.refresh();
        } catch (e) {
          sorry(e);
        }
        setBusy(false);
      }}
    >
      {busy ? "Waking them…" : label}
    </button>
  );
}

// a question from the agents, answered where it stands. sky: on the hero's colour, where the choices are white
export function Answer({ decision: d, on = "page" }: { decision: Decision; on?: "page" | "sky" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const sky = on === "sky";

  async function send(decision: "approve" | "reject", choice: string | undefined, done: string) {
    setBusy(true);
    try {
      const r = await post(`/api/approvals/${d.id}`, { decision, choice });
      setSaid(decision === "approve" ? (r.note ?? done) : "Noted");
      // long enough to read, then the page moves on to the next thing
      setTimeout(() => router.refresh(), 1400);
    } catch (e) {
      sorry(e);
      setBusy(false);
    }
  }

  if (said)
    return (
      <p role="status" className={`flex items-center gap-2 text-[15px] font-semibold ${sky ? "" : "text-go"}`}>
        <Check className="size-5 shrink-0" strokeWidth={2.4} aria-hidden />
        {said}
      </p>
    );

  const main = sky ? "bg-white text-[#14111c] hover:opacity-90" : "bg-ink text-on-ink hover:opacity-90";
  const plain = sky ? "bg-white/20 hover:bg-white/30" : "bg-soft-line/60 hover:bg-soft-line";
  const chip = `inline-flex min-h-11 items-center rounded-full px-[18px] py-2 text-left text-[15px] font-semibold leading-snug transition-colors disabled:opacity-60 ${sky ? "lg:min-h-[50px] lg:px-[22px] lg:text-[16px]" : ""}`;
  const pick = d.options.length > 0;
  return (
    <div className="w-full">
      <div className="flex flex-wrap gap-2">
        {pick
          ? d.options.map((o) => (
              <button key={o.value} type="button" disabled={busy} onClick={() => send("approve", o.value, "Saved to your profile")} className={`${chip} ${sky ? main : plain}`}>
                {o.label}
              </button>
            ))
          : (
            <>
              <button type="button" disabled={busy} onClick={() => send("approve", undefined, d.said)} className={`${chip} ${main}`}>
                {d.yes}
              </button>
              <button type="button" disabled={busy} onClick={() => send("reject", undefined, "Noted")} className={`${chip} ${plain}`}>
                {d.no}
              </button>
            </>
          )}
        {d.free && !typing && (
          <button type="button" disabled={busy} onClick={() => setTyping(true)} className={`${chip} ${sky ? "underline decoration-current/50 underline-offset-4" : "text-muted underline decoration-current/40 underline-offset-4 hover:text-foreground"} !px-2`}>
            Neither
          </button>
        )}
      </div>
      {typing && (
        <form
          className="mt-2.5 flex max-w-md gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void send("approve", text.trim(), "Saved to your profile");
          }}
        >
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label="The right answer" placeholder="The right answer" className="h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-[16px] text-foreground focus-visible:border-foreground/40" />
          <button type="submit" disabled={busy || !text.trim()} className={`${chip} ${main}`}>
            Save
          </button>
        </form>
      )}
      {d.link && (
        <a href={d.link} target={d.link.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={`mt-1 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold underline decoration-current/40 underline-offset-4 ${sky ? "" : "text-muted hover:text-foreground"}`}>
          {d.linkLabel ?? "Open the email"}
          {d.link.startsWith("http") && <ExternalLink className="size-3.5" aria-hidden />}
        </a>
      )}
    </div>
  );
}

// the quick questions that decide their matches open under their own row
export function SharpenRow({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const look = () => {
      if (window.location.hash !== "#sharpen") return;
      setOpen(true);
      requestAnimationFrame(() => box.current?.scrollIntoView({ block: "center" }));
    };
    look();
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, []);
  return (
    <div id="sharpen" ref={box} className="scroll-mt-24">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="group relative block w-full pr-6 text-left">
        {children}
        <ChevronDown className={`absolute right-0 top-1/2 size-[18px] -translate-y-1/2 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div className="pb-4 pt-1">
          <SharpenCard framed={false} />
        </div>
      )}
    </div>
  );
}

// opens the week's report over the page (components/home/weekly-report)
export function ReportRow({ children }: { children: ReactNode }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event("ivw:open-report"))} className="group block w-full text-left">
      {children}
    </button>
  );
}

// the number beside Home says what this page shows, also right after something is answered here
export function HomeCount({ n }: { n: number }) {
  useEffect(() => {
    // after the menu is listening: the tabs come later in the page than this does
    const t = setTimeout(() => window.dispatchEvent(new CustomEvent("ivw:home-count", { detail: n })), 0);
    return () => clearTimeout(t);
  }, [n]);
  return null;
}

// a link from a message opens the question it's about: /dashboard?decide=…
export function FindQuestion({ id }: { id: string | null }) {
  useEffect(() => {
    if (id) document.getElementById(`decide:${id}`)?.scrollIntoView({ block: "center" });
  }, [id]);
  return null;
}
