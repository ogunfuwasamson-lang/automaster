import type { ComponentProps, ReactNode } from "react";

const control =
  "w-full rounded-2xl border border-transparent bg-[var(--quiet)] px-4 text-[16px] text-foreground placeholder:text-muted/75 outline-none transition-[border-color,background-color] focus:border-foreground focus:bg-background";

export function Input({ className = "", ...rest }: ComponentProps<"input">) {
  return <input className={`${control} h-[50px] ${className}`} {...rest} />;
}

export function Textarea({ className = "", ...rest }: ComponentProps<"textarea">) {
  return <textarea className={`${control} py-3 leading-relaxed ${className}`} {...rest} />;
}

export function Select({ className = "", ...rest }: ComponentProps<"select">) {
  return <select className={`${control} h-[50px] pr-8 ${className}`} {...rest} />;
}

export function Field({ label, hint, error, children, className = "" }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-[15px] font-medium text-foreground">{label}</span>
      {children}
      {error ? <span className="block text-[14px] text-stop">{error}</span> : hint ? <span className="block text-[14px] text-muted">{hint}</span> : null}
    </label>
  );
}
