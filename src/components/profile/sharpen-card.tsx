"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { chipClass } from "@/components/ui/chip";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { CITIZENSHIPS } from "@/lib/open-scholarships";
import { passportHint, type SharpenKey, type SharpenQuestion } from "@/lib/sharpen";

type Open = { name: string; href: string; note: string };
type State = { next: SharpenQuestion | null; done: number; total: number; scholarships: Open[] };

// one question, as taps (or a country list for citizenship). shared by the account card and the public matcher.
export function SharpenQuestionView({ q, busy, onAnswer }: { q: SharpenQuestion; busy: boolean; onAnswer: (value: string) => void }) {
  const [country, setCountry] = useState("");
  const [other, setOther] = useState("");
  const hint = passportHint(country === "other" ? other : country);
  return (
    <div>
      <p className="max-w-[28ch] text-balance font-serif text-[25px] leading-[1.1] md:text-[30px]">{q.ask}</p>
      <p className="mt-1.5 max-w-[56ch] text-[16px] leading-[1.4] text-muted">{q.why}</p>
      {q.options.length ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {q.options.map((o) => (
            <button key={o.value} type="button" disabled={busy} onClick={() => onAnswer(o.value)} className={chipClass(false, "md")}>
              {o.label}
            </button>
          ))}
        </div>
      ) : (
        <form
          className="mt-4 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = country === "other" ? other.trim() : country;
            if (v) onAnswer(v);
          }}
        >
          <Select value={country} onChange={(e) => setCountry(e.target.value)} aria-label="Your passport" className="!w-auto min-w-[220px] max-sm:!w-full">
            <option value="">Choose a country</option>
            {CITIZENSHIPS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            <option value="other">Another country</option>
          </Select>
          {country === "other" && (
            <Input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Country" aria-label="Country" className="!w-[200px] max-sm:!w-full" />
          )}
          <Button type="submit" size="lg" disabled={busy || !(country === "other" ? other.trim() : country)}>
            Save
          </Button>
          {hint && (
            <p className="basis-full text-[16px] leading-[1.45] text-signal" role="status">
              {hint}
            </p>
          )}
        </form>
      )}
      <button type="button" disabled={busy} onClick={() => onAnswer("skip")} className="mt-2 inline-flex min-h-11 items-center text-[15.5px] font-semibold text-muted hover:text-foreground">
        Skip this one
      </button>
    </div>
  );
}

export function OpenScholarships({ items, citizenship }: { items: Open[]; citizenship?: string | null }) {
  if (!items.length) return null;
  return (
    <div className="rounded-[22px] bg-[color-mix(in_oklab,var(--go)_10%,var(--background))] p-5">
      <p className="text-[17px] font-[650] leading-[1.3]">{citizenship ? `Big scholarships open to citizens of ${citizenship}` : "Big scholarships open to you"}</p>
      <ul className="mt-2 space-y-2">
        {items.map((s) => (
          <li key={s.href} className="text-[16px] leading-[1.4]">
            <Link href={s.href} target="_blank" className="font-semibold underline-offset-4 hover:underline">
              {s.name}
            </Link>
            <span className="text-muted">, {s.note}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 text-[15.5px] leading-[1.4] text-muted">Your agents check each one against your profile, and add the ones that fit.</p>
    </div>
  );
}

// "Sharpen your matches" for a signed-in applicant (lib/sharpen): one question at a time, each answer saved and the
// matches re-ranked (onAnswered). shown on the setup matches screen and as a daily task on the dashboard. only: just these
// questions, for a page that can't say much without them (the shortlist)
export function SharpenCard({ onAnswered, framed = true, only }: { onAnswered?: () => void; framed?: boolean; only?: SharpenKey[] }) {
  // one they pass over doesn't come straight back: english has no "never ask again" of its own, so it asked twice
  const passed = useRef<SharpenKey[]>([]);
  const wanted = only?.join(",") ?? "";
  const api = () => `/api/profile/sharpen?${new URLSearchParams({ ...(wanted ? { only: wanted } : {}), ...(passed.current.length ? { skip: passed.current.join(",") } : {}) })}`;
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(0); // questions answered in this sitting, for the "updated" note

  useEffect(() => {
    fetch(`/api/profile/sharpen${wanted ? `?only=${wanted}` : ""}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setS(j))
      .catch(() => {});
  }, [wanted]);

  async function answer(value: string) {
    if (!s?.next) return;
    setBusy(true);
    if (value === "skip") passed.current.push(s.next.key);
    const r = await fetch(api(), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: s.next.key, value }) }).catch(() => null);
    const j = r?.ok ? ((await r.json()) as State) : null;
    setBusy(false);
    if (!j) {
      toast.error("Couldn't save that. Try again.");
      return;
    }
    setS(j);
    if (value !== "skip") setShown((n) => n + 1);
    onAnswered?.();
  }

  if (!s) return null;
  const awards = only ? [] : s.scholarships;
  if (!s.next && !shown && !awards.length) return null; // nothing to ask and nothing to show
  const body = (
    <div className="space-y-4">
      {s.next ? (
        <div>
          {!only && (
            <p className="mb-2 flex items-center gap-2 text-[15.5px] text-muted">
              {s.done + 1} of {s.total}, to sharpen your list
              {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            </p>
          )}
          <SharpenQuestionView key={s.next.key} q={s.next} busy={busy} onAnswer={answer} />
        </div>
      ) : (
        <p className="flex items-center gap-2.5 text-[16.5px] leading-[1.4]">
          <Check className="size-5 shrink-0 text-go" strokeWidth={2.8} aria-hidden />
          That&apos;s everything. Your list and your scholarships use it from now on.
        </p>
      )}
      {shown > 0 && s.next && !only && <p className="text-[15.5px] font-semibold text-go">Saved. Your list is up to date.</p>}
      <OpenScholarships items={awards} />
    </div>
  );
  return framed ? (
    <section className="rounded-[28px] bg-soft p-5 [--quiet:var(--surface)] md:p-8" aria-label="A few quick questions">
      {body}
    </section>
  ) : (
    body
  );
}
