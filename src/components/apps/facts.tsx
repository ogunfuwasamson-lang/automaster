import type { ReactNode } from "react";
import { Check, TriangleAlert } from "lucide-react";

// two or three facts side by side: the date, the money, the places
export function Facts({ items }: { items: { top: string; under: ReactNode; hot?: boolean }[] }) {
  return (
    <dl className="grid auto-cols-fr grid-flow-col gap-x-3.5 md:auto-cols-auto md:justify-start md:gap-x-6 [&>div+div]:border-l [&>div+div]:border-line [&>div+div]:pl-3.5 md:[&>div+div]:pl-6">
      {items.map((f) => (
        <div key={f.top} className="flex min-w-0 flex-col-reverse justify-end">
          <dt className="max-w-[20ch] text-[14.5px] leading-[1.3] text-muted md:text-[15px]">{f.under}</dt>
          <dd className={`text-[18px] font-[650] leading-[1.25] md:text-[19px] tracking-[-0.01em] tabular ${f.hot ? "text-signal" : ""}`}>{f.top}</dd>
        </div>
      ))}
    </dl>
  );
}

// reasons: what's in their favour, and what to look at first
export function Points({ items, kind }: { items: string[]; kind: "yes" | "check" }) {
  return (
    <ul className="space-y-3.5">
      {items.map((t) => (
        <li key={t} className="flex gap-3.5 text-[17px] leading-[1.45]">
          {kind === "yes" ? (
            <span aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-go/14 text-go">
              <Check className="size-4" strokeWidth={2.8} />
            </span>
          ) : (
            <span aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-signal/14 text-signal">
              <TriangleAlert className="size-[15px]" strokeWidth={2.4} />
            </span>
          )}
          <span className="max-w-[62ch]">{t}</span>
        </li>
      ))}
    </ul>
  );
}
