"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// the restart buttons (api/admin/restart). each first asks what it would do: how many, and about what it costs at
// recent prices, then does it on "Yes, go". single rows can skip the question (confirm={false})
type Body = { action: string; ids?: string[]; applicationId?: string; userId?: string; usd?: number };
type Result = { ok: boolean; count: number; skipped?: number; estimateUsd?: number | null; note?: string; error?: string };

// actions where nothing to count is still worth doing
const ALWAYS = new Set(["ai_resume", "run_queue", "allow_more", "raise_limit"]);

async function post(body: Body & { dry?: boolean }): Promise<Result> {
  const res = await fetch("/api/admin/restart", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const json = (await res?.json().catch(() => null)) as Result | null;
  return json ?? { ok: false, count: 0, error: "That didn't go through. Try again." };
}

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const money = (usd: number) => (usd < 0.01 ? "under a cent" : `about $${usd.toFixed(2)}`);
function question(r: Result, noun: string, action: string) {
  const parts: string[] = [];
  if (r.count || !ALWAYS.has(action)) parts.push(plural(r.count, noun));
  if (r.estimateUsd) parts.push(`${money(r.estimateUsd)} at recent prices`);
  const head = parts.length ? `${parts.join(", ")}.` : "";
  return [head, r.skipped ? `${r.skipped} skipped.` : "", r.note ?? ""].filter(Boolean).join(" ") || "Go ahead?";
}
function doneText(r: Result, noun: string, action: string) {
  const head = ALWAYS.has(action) && !r.count ? "Done." : `Done: ${plural(r.count, noun)} restarted.`;
  return [head, r.skipped ? `${r.skipped} skipped.` : "", r.note ?? ""].filter(Boolean).join(" ");
}

const btn = "tap inline-flex h-8 items-center whitespace-nowrap rounded-lg border border-line bg-surface px-3 text-[13px] font-medium hover:bg-neutral-50 disabled:opacity-50 dark:hover:bg-neutral-900";
const go = "tap inline-flex h-8 items-center whitespace-nowrap rounded-lg bg-ink px-3 text-[13px] font-medium text-on-ink disabled:opacity-50";

export function RestartButton({ label, noun = "job", body, confirm = true }: { label: string; noun?: string; body: Body; confirm?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Result | null>(null);
  const [done, setDone] = useState<Result | null>(null);
  async function run(dry: boolean) {
    setBusy(true);
    setDone(null);
    const r = await post({ ...body, dry });
    setBusy(false);
    if (dry && r.ok) return setAsk(r);
    setAsk(null);
    setDone(r);
    if (!dry && r.ok) router.refresh();
  }
  if (ask)
    return (
      <span className="inline-flex flex-wrap items-center gap-2 text-[13px]" role="group" aria-label={`Confirm: ${label}`}>
        <span>{question(ask, noun, body.action)}</span>
        <button type="button" className={go} disabled={busy || (ask.count === 0 && !ALWAYS.has(body.action))} onClick={() => run(false)}>
          {busy ? "Working" : ask.count === 0 && !ALWAYS.has(body.action) ? "Nothing to do" : "Yes, go"}
        </button>
        <button type="button" className={btn} disabled={busy} onClick={() => setAsk(null)}>
          Cancel
        </button>
      </span>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={btn} disabled={busy} onClick={() => run(confirm)}>
        {busy ? "Checking" : label}
      </button>
      {done && (
        <span role="status" className={`text-[13px] ${done.ok ? "text-go" : "text-stop"}`}>
          {done.ok ? doneText(done, noun, body.action) : done.error}
        </span>
      )}
    </span>
  );
}

// one application past its AI ceiling: how much more to allow
export function AllowMore({ applicationId }: { applicationId: string }) {
  const [usd, setUsd] = useState(2);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`more-${applicationId}`}>
        Extra AI to allow
      </label>
      <select id={`more-${applicationId}`} value={usd} onChange={(e) => setUsd(Number(e.target.value))} className="h-8 rounded-lg border border-line bg-surface px-2 text-[13px]">
        {[1, 2, 5, 10].map((n) => (
          <option key={n} value={n}>
            ${n} more
          </option>
        ))}
      </select>
      <RestartButton label="Allow and continue" body={{ action: "allow_more", applicationId, usd }} />
    </span>
  );
}

// one account's monthly AI allowance: set its own limit
export function RaiseLimit({ userId, current }: { userId: string; current: number | null }) {
  const [usd, setUsd] = useState(String(Math.max(10, Math.ceil((current ?? 5) * 2))));
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <label className="inline-flex items-center gap-1 text-[13px] text-muted">
        $
        <input type="number" min={5} max={200} value={usd} onChange={(e) => setUsd(e.target.value)} aria-label="New monthly limit in US dollars" className="h-8 w-20 rounded-lg border border-line bg-surface px-2 text-[13px] text-foreground" />
        a month
      </label>
      <RestartButton label="Raise limit and restart" body={{ action: "raise_limit", userId, usd: Number(usd) || 0 }} />
    </span>
  );
}
