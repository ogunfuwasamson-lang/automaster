"use client";
import { useState } from "react";
import { toast } from "sonner";
import { SWITCHES, type MoveSwitches } from "@/lib/move-switch-rules";

// the operator's switch for each part of the work after an admission (lib/move-switches)
export function MoveSwitchPanel({ initial }: { initial: MoveSwitches }) {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  async function flip(id: keyof MoveSwitches) {
    const next = { ...s, [id]: !s[id] };
    setBusy(true);
    const res = await fetch("/api/admin/move", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(next) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return toast.error("Couldn't save the switch");
    setS((await res.json()).switches);
    toast.success(`${SWITCHES.find(([k]) => k === id)?.[1]}: ${next[id] ? "on" : "off"}`);
  }
  return (
    <ul className="divide-y divide-line">
      {SWITCHES.map(([id, name, help]) => (
        <li key={id} className="flex items-center gap-3 px-4 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium">{name}</span>
            <span className="block text-[12px] text-muted">{help}</span>
          </span>
          <button type="button" role="switch" aria-checked={s[id]} aria-label={name} disabled={busy} onClick={() => flip(id)} className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${s[id] ? "bg-go" : "bg-neutral-300 dark:bg-neutral-700"}`}>
            <span className={`absolute left-0 top-0.5 size-5 rounded-full bg-white shadow transition-transform ${s[id] ? "translate-x-[18px]" : "translate-x-0.5"}`} />
          </button>
        </li>
      ))}
    </ul>
  );
}
