"use client";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, CircleDashed, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input, Textarea } from "@/components/ui/field";
import type { ProfileQuestion } from "@/lib/profile-questions";

type Value = string | string[] | null;
const SCHOOL: [string, string, string][] = [
  ["institution", "School or university", ""],
  ["degree", "Degree or certificate", "B.Sc"],
  ["field", "Subject", "Economics"],
  ["end", "Year you finished, or will", "2024"],
  ["grade", "Result", "Second Class Upper"],
];

// one question, in the control that fits it, saved with no AI (api/profile/answers)
function Editor({ q, value, missing = false, focus = false, onDone, onCancel }: { q: ProfileQuestion; value: Value; missing?: boolean; focus?: boolean; onDone: () => void; onCancel: () => void }) {
  const id = useId();
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState(Array.isArray(value) ? value.join(", ") : (value ?? ""));
  const [picked, setPicked] = useState<string[]>(Array.isArray(value) ? value : []);
  const [other, setOther] = useState("");
  const [school, setSchool] = useState<Record<string, string>>({});
  const saving = busy || refreshing;
  // the one before it has gone from the page: keep the keyboard and a screen reader here, not back at the top
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (focus) form.current?.focus({ preventScroll: true });
  }, [focus]);

  async function send(body: { value?: unknown; skip?: true }) {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/profile/answers", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: q.key, ...body }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(res ? ((await res.json().catch(() => ({}))).error ?? "Couldn't save. Try again.") : "Couldn't save. Check your connection and try again.");
    toast.success(body.skip ? "Skipped." : "Saved.");
    onDone();
    refresh(() => router.refresh());
  }
  const typed = other.trim();
  const now = () => (q.kind === "choices" ? [...picked, ...(typed && !picked.includes(typed) ? [typed] : [])] : q.kind === "school" ? school : said);
  const blank = q.kind === "choices" ? !picked.length && !typed : q.kind === "school" ? !school.institution?.trim() : !said.trim();
  const options = q.options ?? [];
  const toggle = (v: string) => setPicked(picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v]);

  return (
    <form
      ref={form}
      tabIndex={-1}
      aria-labelledby={`${id}-ask`}
      className="space-y-3 rounded-2xl border border-line bg-background p-4 outline-none"
      onSubmit={(e) => {
        e.preventDefault();
        void send({ value: now() });
      }}
    >
      <div>
        {q.kind === "choice" || q.kind === "choices" || q.kind === "school" ? (
          <p id={`${id}-ask`} className="text-[14px] font-semibold leading-snug">
            {q.ask}
          </p>
        ) : (
          <label htmlFor={id} id={`${id}-ask`} className="block text-[14px] font-semibold leading-snug">
            {q.ask}
          </label>
        )}
        {q.hint && <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{q.hint}</p>}
      </div>
      {q.kind === "choice" && (
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`${id}-ask`}>
          {options.map((o) => (
            <Chip key={o.value} size="md" on={said === o.value} onClick={() => setSaid(o.value)}>
              {o.label}
            </Chip>
          ))}
        </div>
      )}
      {q.kind === "choices" && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`${id}-ask`}>
            {[...options, ...picked.filter((v) => !options.some((o) => o.value === v)).map((v) => ({ value: v, label: v }))].map((o) => (
              <Chip key={o.value} size="md" on={picked.includes(o.value)} onClick={() => toggle(o.value)}>
                {o.label}
              </Chip>
            ))}
          </div>
          {q.other && <Input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Another one" aria-label="Another one" maxLength={80} />}
        </div>
      )}
      {q.kind === "long" && <Textarea id={id} rows={4} value={said} onChange={(e) => setSaid(e.target.value)} maxLength={1200} />}
      {(q.kind === "list" || q.kind === "text") && (
        <>
          <Input id={id} value={said} onChange={(e) => setSaid(e.target.value)} list={options.length ? `${id}-list` : undefined} />
          {options.length > 0 && (
            <datalist id={`${id}-list`}>
              {options.map((o) => (
                <option key={o.value} value={o.label} />
              ))}
            </datalist>
          )}
        </>
      )}
      {(q.kind === "money" || q.kind === "number") && (
        <div className="relative">
          {q.kind === "money" && <span className="absolute inset-y-0 left-3.5 grid place-items-center text-sm text-muted">$</span>}
          <Input id={id} value={said} onChange={(e) => setSaid(e.target.value)} inputMode="numeric" className={q.kind === "money" ? "pl-7" : ""} />
        </div>
      )}
      {q.kind === "school" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {SCHOOL.map(([k, label, example], i) => (
            <label key={k} className={`block space-y-1 text-[12.5px] font-medium ${i === 0 ? "sm:col-span-2" : ""}`}>
              {label}
              <Input value={school[k] ?? ""} placeholder={example} onChange={(e) => setSchool({ ...school, [k]: e.target.value })} />
            </label>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-stop">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={saving || (blank && (missing || value === null || q.must))}>
          {saving ? "Saving…" : "Save"}
        </Button>
        {q.none && (
          <Button type="button" variant="secondary" disabled={saving} onClick={() => void send({ value: [] })}>
            {q.none}
          </Button>
        )}
        <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        {missing && !q.must && (
          <Button type="button" variant="ghost" disabled={saving} onClick={() => void send({ skip: true })}>
            Skip this
          </Button>
        )}
      </div>
    </form>
  );
}

// a line on the profile that opens where it is: tap it, change it, save
export function AnswerLine({ q, value, shown }: { q: ProfileQuestion; value: Value; shown: ReactNode }) {
  const [open, setOpen] = useState(false);
  const empty = shown === null || shown === undefined || shown === "";
  return (
    <div className="py-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="group -mx-2 flex w-[calc(100%+1rem)] items-start gap-4 rounded-xl px-2 py-2 text-left text-[13.5px] transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900/60"
      >
        <span className="w-32 shrink-0 text-muted">{q.label}</span>
        <span className={`min-w-0 flex-1 ${empty ? "text-muted" : "line-clamp-3 break-words font-medium leading-relaxed"}`}>{empty ? "Not yet" : shown}</span>
        {empty ? (
          <span className="shrink-0 font-bold text-brand">Add</span>
        ) : (
          <>
            <Pencil className="mt-0.5 size-3.5 shrink-0 text-muted group-hover:text-foreground" aria-hidden />
            <span className="sr-only">Change</span>
          </>
        )}
      </button>
      {open && (
        <div className="pb-3 pt-1">
          <Editor q={q} value={value} onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

// what's still missing, one after the other: saving one opens the next
export function MissingAnswers({ questions, start }: { questions: ProfileQuestion[]; start: boolean }) {
  const [open, setOpen] = useState<string | null>(start ? (questions.find((q) => q.kind !== "link")?.key ?? null) : null);
  const [moved, setMoved] = useState(false);
  const go = (key: string | null) => {
    setMoved(true);
    setOpen(key);
  };
  const row = "flex w-full items-center gap-2.5 px-3.5 py-3 text-left text-[13.5px] leading-snug";
  return (
    <ul className="space-y-2">
      {questions.map((q, i) => (
        <li key={q.key} className="rounded-2xl bg-neutral-50 dark:bg-neutral-900/60">
          {q.kind === "link" ? (
            <Link href={q.href!} className={row}>
              <CircleDashed className="size-4 shrink-0 text-signal" aria-hidden />
              <span className="min-w-0 flex-1">{q.ask}</span>
              <ChevronRight className="size-4 shrink-0 text-brand" aria-hidden />
            </Link>
          ) : open === q.key ? (
            <Editor q={q} value={null} missing focus={moved} onDone={() => go(questions.slice(i + 1).find((x) => x.kind !== "link")?.key ?? null)} onCancel={() => go(null)} />
          ) : (
            <button type="button" aria-expanded={false} onClick={() => go(q.key)} className={row}>
              <CircleDashed className="size-4 shrink-0 text-signal" aria-hidden />
              <span className="min-w-0 flex-1">{q.ask}</span>
              <span className="shrink-0 font-bold text-brand">Answer</span>
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
