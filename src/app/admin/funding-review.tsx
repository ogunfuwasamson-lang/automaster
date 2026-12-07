"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Facts = { deadline: string | null; amount_min: number | null; amount_max: number | null; currency: string | null; status: string | null; intl_eligible: boolean | null };

const field = "h-9 rounded-lg border border-line bg-background px-2.5 text-[13px]";

// a person's verdict on one catalog record: looks right, fix a fact or two, or reject (api/admin/funding/review)
export function ReviewActions({ id, facts }: { id: string; facts: Facts }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [fixing, setFixing] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  async function send(outcome: "ok" | "fixed" | "rejected", fields?: Record<string, unknown>, notes?: string) {
    setBusy(true);
    setErr("");
    const res = await fetch("/api/admin/funding/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, outcome, fields, notes }) }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res?.ok) {
      setErr(data?.error ?? "That didn't go through. Try again.");
      return;
    }
    setDone(outcome === "ok" ? "Marked right" : outcome === "fixed" ? "Fixed" : "Rejected");
    setFixing(false);
    router.refresh();
  }

  if (done) return <span className="text-[13px] font-medium text-go">{done}</span>;
  return (
    <div className="flex w-full flex-col items-end gap-2 sm:w-auto">
      <div className="flex flex-wrap justify-end gap-1.5">
        <button type="button" disabled={busy} onClick={() => send("ok")} className="tap min-h-9 rounded-lg border border-line bg-surface px-3 text-[13px] transition hover:border-foreground/40 disabled:opacity-50">
          Looks right
        </button>
        <button type="button" disabled={busy} onClick={() => setFixing((x) => !x)} aria-expanded={fixing} className="tap min-h-9 rounded-lg border border-line bg-surface px-3 text-[13px] transition hover:border-foreground/40 disabled:opacity-50">
          Fix
        </button>
        <button type="button" disabled={busy} onClick={() => send("rejected")} className="tap min-h-9 rounded-lg border border-line bg-surface px-3 text-[13px] text-stop transition hover:border-stop/50 disabled:opacity-50">
          Reject
        </button>
      </div>
      {fixing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const intl = String(f.get("intl_eligible") ?? "");
            const fields: Record<string, unknown> = {};
            for (const k of ["deadline", "amount_min", "amount_max", "currency", "status"] as const) {
              const v = String(f.get(k) ?? "");
              const was = facts[k] == null ? "" : String(facts[k]);
              if (v !== was) fields[k] = v;
            }
            if (intl !== (facts.intl_eligible == null ? "" : String(facts.intl_eligible))) fields.intl_eligible = intl === "" ? null : intl === "true";
            send("fixed", fields, String(f.get("notes") ?? ""));
          }}
          className="grid w-full max-w-[34rem] grid-cols-2 gap-2 rounded-xl border border-line bg-background p-3 text-[12.5px] sm:grid-cols-3"
        >
          <label className="grid gap-1">
            <span className="text-muted">Deadline</span>
            <input name="deadline" type="date" defaultValue={facts.deadline ?? ""} className={field} />
          </label>
          <label className="grid gap-1">
            <span className="text-muted">Amount from</span>
            <input name="amount_min" inputMode="decimal" defaultValue={facts.amount_min ?? ""} className={field} />
          </label>
          <label className="grid gap-1">
            <span className="text-muted">Amount up to</span>
            <input name="amount_max" inputMode="decimal" defaultValue={facts.amount_max ?? ""} className={field} />
          </label>
          <label className="grid gap-1">
            <span className="text-muted">Currency</span>
            <input name="currency" maxLength={3} defaultValue={facts.currency ?? ""} placeholder="GBP" className={`${field} uppercase`} />
          </label>
          <label className="grid gap-1">
            <span className="text-muted">Status</span>
            <select name="status" defaultValue={facts.status ?? ""} className={field}>
              <option value="">Unchanged</option>
              {["open", "upcoming", "rolling", "closed", "unknown", "discontinued"].map((s) => (
                <option key={s} value={s}>
                  {s === "discontinued" ? "ended" : s}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-muted">International students</span>
            <select name="intl_eligible" defaultValue={facts.intl_eligible == null ? "" : String(facts.intl_eligible)} className={field}>
              <option value="">Not stated</option>
              <option value="true">Can apply</option>
              <option value="false">Can&apos;t apply</option>
            </select>
          </label>
          <label className="col-span-2 grid gap-1 sm:col-span-3">
            <span className="text-muted">Note (what the page says)</span>
            <input name="notes" maxLength={1000} className={field} />
          </label>
          <div className="col-span-2 flex justify-end gap-2 sm:col-span-3">
            <button type="button" onClick={() => setFixing(false)} className="tap min-h-9 rounded-lg px-3 text-[13px] text-muted hover:text-foreground">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="tap min-h-9 rounded-lg bg-ink px-3.5 text-[13px] font-medium text-on-ink disabled:opacity-50">
              {busy ? "Saving" : "Save the fix"}
            </button>
          </div>
        </form>
      ) : null}
      {err ? <p className="text-[12.5px] text-stop">{err}</p> : null}
    </div>
  );
}
