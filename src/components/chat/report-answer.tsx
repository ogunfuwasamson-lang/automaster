"use client";
import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, Flag, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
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
      <p role="status" className="mt-1.5 flex items-center gap-2 text-[14.5px] text-muted">
        <Check className="size-4" aria-hidden /> Reported. We read every one.
      </p>
    );
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="inline-flex min-h-10 items-center gap-1.5 text-[14.5px] text-muted transition-colors hover:text-foreground">
        <Flag className="size-[15px]" aria-hidden /> Report
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} collisionPadding={16} className="menu-pop pop z-[70] w-[min(344px,calc(100vw-32px))] p-5 outline-none">
          <fieldset>
            <legend className="font-serif text-[22px] leading-[1.15]">What&apos;s wrong with it?</legend>
            <div className="mt-2">
              {REPORT_WHY.map((w) => (
                <label key={w.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-[16px]">
                  <input type="radio" name="why" checked={why === w.id} onChange={() => setWhy(w.id)} className="size-5 accent-[var(--foreground)]" />
                  {w.label}
                </label>
              ))}
            </div>
          </fieldset>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} aria-label="Anything to add" placeholder="Anything to add?" className="mt-2 resize-none [--quiet:var(--soft)]" />
          {error && (
            <p role="alert" className="mt-2 text-[15px] text-stop">
              {error}
            </p>
          )}
          <Button className="mt-3 w-full" disabled={!why || state === "busy"} onClick={() => void send()}>
            {state === "busy" && <LoaderCircle className="size-[18px] animate-spin" aria-hidden />} Send report
          </Button>
          <p className="mt-2.5 text-[14.5px] leading-[1.35] text-muted">A person at Ivyward reads it, with the answer.</p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
