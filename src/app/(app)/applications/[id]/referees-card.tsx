"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Panel } from "@/components/ui/page";
import { ThingPic } from "@/components/ui/soft";
import { refereeProblem } from "@/lib/referees";

type Person = { name: string; email: string; relationship: string };
const nobody = (): Person => ({ name: "", email: "", relationship: "" });
const WHO = { grad: ["Lecturer", "Supervisor", "Manager"], school: ["Teacher", "Head teacher", "Coach"] };

// the people who can write their references, asked for on the day the application starts (lib/referees). start: ones they've
// named before without an email
export function RefereesCard({ title, line, more, grad, start = [] }: { title: string; line: string; more: number; grad: boolean; start?: { name: string; relationship: string | null }[] }) {
  const router = useRouter();
  const [people, setPeople] = useState<Person[]>(() => Array.from({ length: Math.max(1, Math.min(more, 3), start.length) }, (_, i) => ({ ...nobody(), name: start[i]?.name ?? "", relationship: start[i]?.relationship ?? "" })));
  const [wrong, setWrong] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (i: number, k: keyof Person, v: string) => {
    setPeople(people.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
    if (wrong[i]) setWrong(Object.fromEntries(Object.entries(wrong).filter(([n]) => Number(n) !== i)));
  };
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const filled = people.map((p, i) => ({ p, i })).filter(({ p }) => p.name.trim() || p.email.trim());
    const bad = Object.fromEntries((filled.length ? filled : [{ p: people[0], i: 0 }]).flatMap(({ p, i }) => (refereeProblem(p) ? [[i, refereeProblem(p)!]] : [])));
    setWrong(bad);
    if (Object.keys(bad).length) return;
    setBusy(true);
    const res = await fetch("/api/profile/referees", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ referees: filled.map(({ p }) => p) }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return void toast.error((await res?.json().catch(() => null))?.error ?? "Couldn't save that. Try again");
    toast.success(filled.length === 1 ? "Saved. You read the email before it goes" : "Saved. You read each email before it goes");
    router.refresh();
  }
  return (
    <section id="references" aria-labelledby="references-h" className="scroll-mt-24">
      <Panel className="p-5 md:p-7">
        <div className="mb-5 flex items-start gap-4">
          <ThingPic thing="envelope" size={60} />
          <div className="min-w-0">
            <h2 id="references-h" className="font-serif text-[27px] leading-[1.08] md:text-[32px]">
              {title}
            </h2>
            <p className="mt-1.5 max-w-[60ch] text-pretty text-[16px] leading-[1.42] text-muted">{line}</p>
          </div>
        </div>
        <form onSubmit={save} className="space-y-5">
          {people.map((p, i) => (
            <fieldset key={i} className={i ? "border-t border-soft-line pt-5" : ""}>
              <legend className="sr-only">Person {i + 1}</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Their name">
                  <Input value={p.name} onChange={(e) => set(i, "name", e.target.value)} placeholder="Dr Ada Bello" autoComplete="off" />
                </Field>
                <Field label="Their email">
                  <Input type="email" inputMode="email" value={p.email} onChange={(e) => set(i, "email", e.target.value)} placeholder="Their work email, if they have one" autoComplete="off" />
                </Field>
              </div>
              <div role="group" aria-label="Who they are to you" className="mt-3 flex flex-wrap items-center gap-2">
                {WHO[grad ? "grad" : "school"].map((w) => (
                  <button key={w} type="button" aria-pressed={p.relationship === w} onClick={() => set(i, "relationship", p.relationship === w ? "" : w)} className={`min-h-11 rounded-full px-3.5 text-[15.5px] font-semibold transition-colors sm:px-4 ${p.relationship === w ? "bg-foreground text-background" : "bg-[var(--quiet)] hover:bg-foreground/10"}`}>
                    {w}
                  </button>
                ))}
              </div>
              {wrong[i] ? (
                <p role="alert" className="mt-2.5 text-[15px] text-stop">
                  {wrong[i]}
                </p>
              ) : null}
            </fieldset>
          ))}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <Button type="submit" size="lg" disabled={busy}>
              {busy ? "Saving…" : people.length > 1 ? "Save them" : "Save"}
            </Button>
            {people.length < 3 && (
              <button type="button" onClick={() => setPeople([...people, nobody()])} className="inline-flex min-h-11 items-center gap-1.5 text-[15.5px] font-semibold underline decoration-current/30 underline-offset-4 hover:decoration-current">
                <Plus className="size-4" aria-hidden /> Another person
              </button>
            )}
          </div>
          <p className="text-[15px] leading-[1.4] text-muted">Your agents write the emails. Nothing goes to anybody until you&apos;ve read it and pressed send.</p>
        </form>
      </Panel>
    </section>
  );
}
