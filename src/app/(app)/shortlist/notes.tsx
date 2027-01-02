"use client";
import { useState } from "react";
import { Chip } from "@/components/ui/chip";
import { ShowList } from "@/components/ui/clamp";
import { h2Class } from "@/components/ui/page";
import { softClass } from "@/components/ui/soft";

// what the agents learned about each place while they searched: one place at a time, three notes at first
export function StrategyNotes({ notes, regions }: { notes: { region: string; text: string }[]; regions: Record<string, string> }) {
  const keys = [...new Set(notes.map((n) => n.region))];
  const [region, setRegion] = useState(keys[0]);
  return (
    <section aria-labelledby="notes-h" className={`${softClass} p-5 md:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="notes-h" className={h2Class}>
          What your agents learned
        </h2>
        {keys.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {keys.map((k) => (
              <Chip key={k} on={region === k} onClick={() => setRegion(k)}>
                {regions[k] ?? k}
              </Chip>
            ))}
          </div>
        )}
      </div>
      <ul className="mt-4 max-w-[78ch] space-y-3">
        <ShowList
          key={region}
          items={notes.filter((n) => n.region === region)}
          first={3}
          label="notes"
          render={(n, i) => (
            <li key={i} className="flex gap-3.5 text-[16px] leading-[1.45]">
              <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-muted" aria-hidden />
              {n.text}
            </li>
          )}
        />
      </ul>
    </section>
  );
}
