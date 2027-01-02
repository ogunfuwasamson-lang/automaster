"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Panel } from "@/components/ui/page";

// asked until somebody knows their first day of class: every date in the plan is worked back from it (lib/move-plan
// guessed). it's in the offer letter, and the agents look for it on the school's page as well
export function StartDay({ around, today }: { around: string; today: string }) {
  const router = useRouter();
  const [day, setDay] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!day) return;
    setBusy(true);
    const res = await fetch("/api/move", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "settings", start_date: day }) }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return toast.error(json?.error ?? "Couldn't save that");
    toast.success("Saved. Your plan has its real dates");
    router.refresh();
  }
  return (
    <Panel id="start" tone="signal" className="scroll-mt-24 p-5 md:p-7">
      <form onSubmit={save} className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="text-[21px] font-[650] leading-[1.2]">When is your first day of class?</h2>
          <p className="mt-1.5 max-w-[56ch] text-pretty text-[16.5px] leading-[1.42]">It&apos;s in your offer letter. Until you add it, your dates are worked back from {around}, when courses there usually start.</p>
        </div>
        <div className="flex w-full items-center gap-2.5 sm:w-auto">
          <label className="min-w-0 flex-1 sm:w-[210px] sm:flex-none">
            <span className="sr-only">Your first day of class</span>
            <Input type="date" required min={today} value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          <Button type="submit" size="lg" disabled={busy || !day}>
            Save
          </Button>
        </div>
      </form>
    </Panel>
  );
}
