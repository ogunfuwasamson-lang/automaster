"use client";
import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, Flag, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { REPORT_WHY, type ReportWhere, type ReportWhy } from "@/lib/answer-reports";

// under every answer Ivyward AI gives: a way to say it was offensive, unsafe or wrong
export function ReportAnswer({ text, where }: { text: string; where: ReportWhere }) {
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<ReportWhy | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!why) return;
    setState("busy");
    setError(null);
    try {
      const r = await fetch("/api/answers/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ why, where, text: text.slice(0, 6000), note: note.trim() || undefined }) });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error);
      setState("sent");
      setOpen(false);
    } catch (e) {
      setState("idle");
      setError((e instanceof Error && e.message) || "Couldn't send it. Check your connection and try again.");
    }
  }

  if (state === "sent")
    return (
      <p role="status" className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-muted">
        <Check className="size-3.5" aria-hidden /> Reported. Thank you: we read every one.
      </p>
    );
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="-ml-1.5 mt-1 inline-flex min-h-8 items-center gap-1.5 rounded-lg px-1.5 text-[12.5px] text-muted transition-colors hover:text-foreground">
        <Flag className="size-3.5" aria-hidden /> Report
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} collisionPadding={16} className="z-50 w-[min(20rem,calc(100vw-32px))] rounded-2xl border border-line bg-surface p-4 shadow-lift">
          <fieldset>
            <legend className="font-serif text-[18px] leading-snug">What&apos;s wrong with it?</legend>
            <div className="mt-2 space-y-0.5">
              {REPORT_WHY.map((w) => (
                <label key={w.id} className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-1.5 text-[14px] hover:bg-neutral-100 dark:hover:bg-neutral-900">
                  <input type="radio" name="why" checked={why === w.id} onChange={() => setWhy(w.id)} className="size-4 accent-[var(--brand)]" />
                  {w.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-3 block text-[13px] text-muted">
            Anything to add? (optional)
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} className="mt-1 w-full resize-none rounded-lg border border-line bg-background px-3 py-2 text-[14px] text-foreground outline-none focus:border-neutral-400" />
          </label>
          {error && <p role="alert" className="mt-2 text-[13px] text-stop">{error}</p>}
          <Button size="sm" className="mt-3 w-full" disabled={!why || state === "busy"} onClick={() => void send()}>
            {state === "busy" && <LoaderCircle className="size-4 animate-spin" aria-hidden />} Send report
          </Button>
          <p className="mt-2 text-[12px] leading-snug text-muted">A person at Ivyward reads it, with the answer.</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
