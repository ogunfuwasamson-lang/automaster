"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// once an offer is accepted, the comparison folds into one line (redesign, 4 dec 2026): the offer they chose, any
// other still waiting for an answer with a Decline, and the full comparison a tap away. declining is their tap
// (lib/policy decide.offer); the polite email to the school is drafted for them to send

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (d: string) => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`;

export function OfferLine({ school, acceptedAt, open, children }: { school: string; acceptedAt: string | null; open: { id: string; school: string; acceptBy: string | null }[]; children: ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  async function decline(id: string, name: string) {
    setBusy(id);
    const res = await fetch(`/api/applications/${id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "decline_offer" }) });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return toast.error(json.error ?? "Couldn't save that");
    toast.success(`Declined ${name}. Your agents wrote a polite email for you to send.`);
    router.refresh();
  }
  return (
    <div className="rounded-2xl border border-line bg-surface shadow-card" id="offers">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
        <Check className="size-5 shrink-0 text-go" aria-hidden />
        <p className="min-w-[220px] flex-1 text-[14.5px]">
          You accepted <span className="font-semibold">{school}</span>
          {acceptedAt ? ` on ${day(acceptedAt)}` : ""}.
          {open.map((o) => (
            <span key={o.id} className="text-muted">
              {" "}
              {o.school} still needs your answer{o.acceptBy ? `, by ${day(o.acceptBy)}` : ""}.
            </span>
          ))}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {open.map((o) => (
            <Button key={o.id} variant="secondary" className="h-11" disabled={busy === o.id} onClick={() => decline(o.id, o.school)}>
              Decline {o.school}
            </Button>
          ))}
          <Button variant="ghost" className="h-11" aria-expanded={show} onClick={() => setShow((x) => !x)}>
            {show ? "Hide the offers" : "Compare the offers"} <ChevronDown className={`size-4 transition-transform ${show ? "rotate-180" : ""}`} aria-hidden />
          </Button>
        </div>
      </div>
      {show && <div className="border-t border-line p-4">{children}</div>}
    </div>
  );
}
