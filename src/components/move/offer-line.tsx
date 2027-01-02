"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/page";

const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const day = (d: string) => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`;

// once an offer is accepted, the schools that still wait for an answer. saying no is their tap (lib/policy
// decide.offer); the polite email to the school is written for them to send
export function StillWaiting({ open }: { open: { id: string; school: string; acceptBy: string | null }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  async function decline(id: string, name: string) {
    setBusy(id);
    const res = await fetch(`/api/applications/${id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "decline_offer" }) });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return toast.error(json.error ?? "Couldn't save that");
    toast.success(`Done. Your agents wrote ${name} a polite email for you to send`);
    router.refresh();
  }
  if (!open.length) return null;
  return (
    <Panel tone="signal" className="px-5 py-2 md:px-6">
      {open.map((o, n) => (
        <div key={o.id} className={`flex flex-wrap items-center justify-between gap-x-5 gap-y-3 py-3.5 ${n ? "border-t border-soft-line" : ""}`}>
          <p className="min-w-0 flex-1 basis-56 text-[17px] leading-[1.35]">
            <span className="font-[650]">{o.school} is waiting for your answer</span>
            {o.acceptBy ? `, by ${day(o.acceptBy)}` : ""}. You&apos;re going somewhere else, so let them know.
          </p>
          <Button disabled={busy === o.id} onClick={() => decline(o.id, o.school)}>
            Say no, kindly
          </Button>
        </div>
      ))}
    </Panel>
  );
}
