"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DETAIL_GROUPS, type DetailField, type PortalDetails, type RecommenderRow } from "@/lib/portal-fields";
import { Button } from "@/components/ui/button";
import { chipClass } from "@/components/ui/chip";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { h2Class } from "@/components/ui/page";

const blankRec = (): RecommenderRow => ({ name: "", email: "", title: "", organization: "", relationship: "", phone: "" });
const filled = (v: unknown) => typeof v === "string" && v.trim() !== "";

// one detail, with the control that fits it: buttons for a short list, a dropdown for a longer one, a text box
function DetailInput({ f, value, onChange }: { f: DetailField; value: string; onChange: (v: string) => void }) {
  const kind = f.kind ?? "text";
  const opts = f.options ?? [];
  if ((kind === "yes_no" || kind === "select") && opts.length <= 6) {
    return (
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={f.label}>
        {opts.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(value === o ? "" : o)} className={chipClass(value === o)}>
            {o}
          </button>
        ))}
      </div>
    );
  }
  if (kind === "select") {
    return (
      <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={f.label}>
        <option value="">Choose</option>
        {opts.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </Select>
    );
  }
  if (kind === "long") return <Textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2} aria-label={f.label} className="field-sizing-content min-h-[76px]" />;
  return <Input type={kind === "url" ? "url" : kind} value={value} onChange={(e) => onChange(e.target.value)} />;
}
const REC_FIELDS: [keyof RecommenderRow, string, string?][] = [
  ["name", "Name"],
  ["email", "Email", "email"],
  ["title", "Job title"],
  ["organization", "Where they work"],
  ["relationship", "How they know you"],
  ["phone", "Phone", "tel"],
];

// what application portals ask that the study profile doesn't cover. the runner fills forms from this.
export function PortalDetailsForm({ details, recommenders, setup = false }: { details: PortalDetails; recommenders: RecommenderRow[]; setup?: boolean }) {
  const [d, setD] = useState<PortalDetails>(details);
  const [recs, setRecs] = useState<RecommenderRow[]>(recommenders.length ? recommenders : [blankRec()]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const router = useRouter();
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const setRec = (i: number, k: keyof RecommenderRow, v: string) => {
    setRecs(recs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
    setDirty(true);
  };

  return (
    <form
      className="space-y-9"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        const res = await fetch("/api/profile/details", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ details: d, recommenders: recs.filter((r) => r.name.trim()) }),
        });
        setSaving(false);
        if (!res.ok) return toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't save");
        setDirty(false);
        if (setup) {
          // the end of setup: back home, where the shortlist banner shows the agents at work
          const out = (await res.json().catch(() => ({}))) as { missing?: string[] };
          toast.success(out.missing?.length ? "Saved. Your agents have started; check the bell for what's still missing." : "Saved. Your agents have started.");
          router.push("/dashboard");
          return;
        }
        toast.success("Saved. The agents use these on every form.");
        router.refresh();
      }}
    >
      <div className="space-y-3">
        {DETAIL_GROUPS.map((g, gi) => {
          const done = g.fields.filter((f) => filled(d[f.key])).length;
          return (
            <details key={g.id} open={gi === 0 || (setup && gi < 2)} className="group rounded-[24px] bg-soft [--quiet:var(--surface)]">
              <summary className="flex min-h-[72px] cursor-pointer list-none items-center gap-3 px-5 py-3.5 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-semibold leading-[1.25]">{g.title}</span>
                  <span className="mt-0.5 block text-[15px] leading-[1.35] text-muted">{g.why}</span>
                </span>
                <span className={`inline-flex shrink-0 items-center gap-1 text-[15px] tabular ${done === g.fields.length ? "font-semibold text-go" : "text-muted"}`}>
                  {done === g.fields.length ? <Check className="size-[18px]" strokeWidth={2.6} aria-hidden /> : null}
                  {done === g.fields.length ? "Done" : `${done} of ${g.fields.length}`}
                </span>
                <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <div className="grid gap-5 border-t border-soft-line px-5 pb-6 pt-5 sm:grid-cols-2">
                {g.fields.map((f) => (
                  <div key={f.key} className={f.kind === "long" || (f.options?.length ?? 0) > 3 ? "sm:col-span-2" : ""}>
                    <Field label={f.label}>
                      <DetailInput
                        f={f}
                        value={(d[f.key] as string | null | undefined) ?? ""}
                        onChange={(v) => {
                          setD({ ...d, [f.key]: v });
                          setDirty(true);
                        }}
                      />
                    </Field>
                    {f.hint && <p className="mt-1.5 text-[14.5px] leading-[1.35] text-muted">{f.hint}</p>}
                  </div>
                ))}
              </div>
            </details>
          );
        })}
      </div>

      <fieldset className="space-y-3">
        <legend className={h2Class}>Your referees</legend>
        <p className="text-[15.5px] leading-[1.4] text-muted">The form emails each of them a link for their letter. Tell them it&apos;s coming.</p>
        {recs.map((r, i) => (
          <div key={i} className="rounded-[24px] bg-soft p-5 [--quiet:var(--surface)]">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[17px] font-semibold">{r.name.trim() || `Referee ${i + 1}`}</span>
              <button
                type="button"
                onClick={() => {
                  setRecs(recs.filter((_, j) => j !== i));
                  setDirty(true);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold text-muted hover:text-stop"
              >
                <Trash2 className="size-4" aria-hidden /> Remove
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {REC_FIELDS.map(([k, label, type]) => (
                <Field key={k} label={label}>
                  <Input type={type ?? "text"} value={r[k] ?? ""} onChange={(e) => setRec(i, k, e.target.value)} />
                </Field>
              ))}
            </div>
          </div>
        ))}
        {recs.length < 6 && (
          <Button type="button" variant="secondary" onClick={() => setRecs([...recs, blankRec()])}>
            <Plus className="size-[18px]" aria-hidden /> Add a referee
          </Button>
        )}
      </fieldset>

      <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+74px)] z-20 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[30px] bg-surface p-2.5 pr-5 shadow-[0_0_0_1.5px_var(--line),0_12px_32px_rgb(20_17_28/0.12)] lg:bottom-5">
        <Button type="submit" size="lg" disabled={saving || (!dirty && !setup)}>
          {saving ? "Saving…" : setup ? "Save, and finish setup" : dirty ? "Save" : "Saved"}
        </Button>
        <span className="min-w-0 flex-1 basis-48 text-[15px] leading-[1.35] text-muted">{dirty ? <span className="font-semibold text-foreground">You have changes to save.</span> : "We never keep passport or ID numbers. Your agents leave those boxes for you."}</span>
      </div>
    </form>
  );
}
