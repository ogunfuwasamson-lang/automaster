"use client";
import type { ReactNode } from "react";

// on or off, as the phone apps draw it
export function Switch({ on, onChange, disabled = false, label, id }: { on: boolean; onChange: (next: boolean) => void; disabled?: boolean; label?: string; id?: string }) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-[32px] w-[54px] shrink-0 rounded-full transition-colors disabled:opacity-60 ${on ? "bg-go" : "bg-soft-line dark:bg-neutral-700"}`}
    >
      <span className={`absolute left-[3px] top-[3px] size-[26px] rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)] transition-transform ${on ? "translate-x-[22px]" : ""}`} />
    </button>
  );
}

// a line that says what it does, with the switch at its end
export function SwitchRow({ title, detail, on, onChange, disabled, picture }: { title: ReactNode; detail?: ReactNode; on: boolean; onChange: (next: boolean) => void; disabled?: boolean; picture?: ReactNode }) {
  return (
    <label className="flex min-h-[68px] cursor-pointer items-center gap-3.5 py-3">
      {picture}
      <span className="min-w-0 flex-1">
        <span className="block text-[16.5px] font-semibold leading-[1.25]">{title}</span>
        {detail ? <span className="mt-0.5 block text-[15px] leading-[1.35] text-muted">{detail}</span> : null}
      </span>
      <Switch on={on} onChange={onChange} disabled={disabled} />
    </label>
  );
}
