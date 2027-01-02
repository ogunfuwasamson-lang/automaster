"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { wordsFor } from "@/lib/decision-words";

export interface Decision {
  id: string;
  kind: string;
  title: string;
  summary: string | null;
  payload: { topic?: string; options?: string[]; ids?: string[]; link?: string | null; linkLabel?: string; due?: string | null };
}

// one-tap items in the applicant's queue. source conflicts get their options as buttons plus "neither".
export function Decisions({ items }: { items: Decision[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [custom, setCustom] = useState<Record<string, string>>({});

  async function decide(id: string, decision: "approve" | "reject", choice?: string, done?: string) {
    setBusy(id);
    const res = await fetch(`/api/approvals/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision, choice }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) toast.error(json.error ?? "Couldn't save that");
    else toast.success(decision === "approve" ? (json.note ?? done ?? "Saved") : "Dismissed");
    setBusy(null);
    router.refresh();
  }

  if (!items.length) return null;
  return (
    <ul className="divide-y divide-signal/15">
      {items.map((d) => {
        const [yes, no, done] = wordsFor(d.kind);
        return (
          <li key={d.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <p className="text-[17px] font-semibold leading-[1.3]">{d.title}</p>
              {d.summary && <p className="mt-0.5 text-[15.5px] leading-[1.4] text-muted">{d.summary}</p>}
              {d.payload.link && (
                <a href={d.payload.link} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-9 items-center gap-1.5 text-[15.5px] font-semibold underline underline-offset-4">
                  {d.payload.linkLabel ?? "Open the email"} <ExternalLink className="size-4" aria-hidden />
                </a>
              )}
              {d.kind === "decision_check" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {(d.payload.options ?? []).map((o, n) => (
                    <Button key={o} variant={n === 0 ? "signal" : "secondary"} disabled={busy === d.id} onClick={() => decide(d.id, "approve", d.payload.ids?.[n] ?? o)}>
                      {o}
                    </Button>
                  ))}
                </div>
              )}
              {d.kind === "fact_confirm" && (
                <div className="mt-3 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {(d.payload.options ?? []).map((o) => (
                      <Button key={o} variant="secondary" disabled={busy === d.id} onClick={() => decide(d.id, "approve", o, "Saved to your profile")} className="h-auto whitespace-normal py-2 text-left">
                        {o}
                      </Button>
                    ))}
                  </div>
                  <form
                    className="flex max-w-lg gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = custom[d.id]?.trim();
                      if (v) decide(d.id, "approve", v, "Saved to your profile");
                    }}
                  >
                    <Input value={custom[d.id] ?? ""} onChange={(e) => setCustom((c) => ({ ...c, [d.id]: e.target.value }))} placeholder="Neither. Type the right one" />
                    <Button size="lg" type="submit" disabled={busy === d.id || !custom[d.id]?.trim()}>
                      Save
                    </Button>
                  </form>
                </div>
              )}
            </div>
            {d.kind !== "fact_confirm" && d.kind !== "decision_check" && (
              <div className="flex shrink-0 gap-2">
                <Button variant={d.kind === "record_decision" ? "signal" : "primary"} disabled={busy === d.id} onClick={() => decide(d.id, "approve", undefined, done)}>{yes}</Button>
                <Button variant="secondary" disabled={busy === d.id} onClick={() => decide(d.id, "reject")}>{no}</Button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
