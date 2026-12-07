"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// staff: pause every AI call for an hour, four hours or a day, or lift a pause (api/admin/ai-pause). the choice is
// shown before it's made: two steps, no browser confirm()
export function AiPause({ pausedUntil }: { pausedUntil: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const paused = pausedUntil > Date.now();

  async function send(hours: 0 | 1 | 4 | 24) {
    setBusy(true);
    setErr("");
    const res = await fetch("/api/admin/ai-pause", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ hours }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setErr("That didn't go through. Try again.");
      return;
    }
    setOpen(false);
    router.refresh();
  }

  if (paused)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] text-stop">Paused until {new Date(pausedUntil).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC</span>
        <button type="button" disabled={busy} onClick={() => send(0)} className="tap min-h-10 rounded-[10px] bg-ink px-4 text-[13.5px] font-medium text-on-ink disabled:opacity-50">
          {busy ? "Resuming" : "Resume AI now"}
        </button>
        {err ? <span className="text-[12.5px] text-stop">{err}</span> : null}
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-2">
      {open ? (
        <>
          <span className="text-[13px] text-muted">Pause every AI call for</span>
          {([1, 4, 24] as const).map((h) => (
            <button key={h} type="button" disabled={busy} onClick={() => send(h)} className="tap min-h-10 rounded-[10px] border border-stop/50 px-3 text-[13.5px] font-medium text-stop transition hover:border-stop disabled:opacity-50">
              {h === 24 ? "a day" : h === 1 ? "an hour" : `${h} hours`}
            </button>
          ))}
          <button type="button" onClick={() => setOpen(false)} className="tap min-h-10 rounded-[10px] px-3 text-[13.5px] text-muted hover:text-foreground">
            Cancel
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="tap min-h-10 rounded-[10px] border border-stop/50 px-4 text-[13.5px] font-medium text-stop transition hover:border-stop">
          Pause all AI calls
        </button>
      )}
      {err ? <span className="text-[12.5px] text-stop">{err}</span> : null}
    </div>
  );
}
