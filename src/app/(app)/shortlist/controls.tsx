"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Award, LoaderCircle, Plus, Search, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { DEGREES } from "@/lib/study-choices";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input, Select } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { ActionIcon, actionRow, actionWords, softClass, ThingPic } from "@/components/ui/soft";
import { SwitchRow } from "@/components/ui/switch";
import { studentStatusOf } from "@/lib/funding-status";

const post = async (url: string, body?: unknown, method = "POST") => {
  const res = await fetch(url, { method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) });
  return { ok: res.ok, j: (await res.json().catch(() => ({}))) as { error?: string; applicationId?: string; started?: number } };
};

export function ReconButton({ running, hasRows, size = "md", variant = "primary" }: { running: boolean; hasRows: boolean; size?: "md" | "lg"; variant?: "primary" | "secondary" }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <Button
      size={size}
      variant={variant}
      disabled={busy || running}
      onClick={async () => {
        setBusy(true);
        const { ok, j } = await post("/api/recon/start");
        if (!ok) toast.error(j.error ?? "Couldn't start the search");
        else toast.success("Your agents are searching. New programmes appear here as they're checked.");
        setBusy(false);
        router.refresh();
      }}
    >
      {running ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : <Search className="size-[18px]" aria-hidden />}
      {running ? "Searching…" : hasRows ? "Find more" : "Build my shortlist"}
    </Button>
  );
}

export function ScholarshipButton({ running, size = "md", variant = "primary" }: { running: boolean; size?: "md" | "lg"; variant?: "primary" | "secondary" }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <Button
      size={size}
      variant={variant}
      disabled={busy || running}
      onClick={async () => {
        setBusy(true);
        const { ok, j } = await post("/api/recon/scholarships");
        if (!ok) toast.error(j.error ?? "Couldn't start");
        else toast.success("Looking for scholarships that fit you");
        setBusy(false);
        router.refresh();
      }}
    >
      {running ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : <Award className="size-[18px]" aria-hidden />}
      {running ? "Looking…" : "Find scholarships"}
    </Button>
  );
}

// on or off their shortlist, as a button or as a row in a list of things to do
export function MoveButton({ id, to, label, row = false, size = "md", className = "" }: { id: string; to: "shortlisted" | "dropped"; label: string; row?: boolean; size?: "md" | "lg"; className?: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const go = async () => {
    setBusy(true);
    const { ok, j } = await post(`/api/applications/${id}`, { status: to });
    if (!ok) toast.error(j.error ?? "Couldn't move it");
    else toast.success(to === "dropped" ? "Set aside. You can add it back any time" : "On your shortlist");
    setBusy(false);
    router.refresh();
  };
  const Icon = to === "dropped" ? X : label.toLowerCase().includes("back") ? Undo2 : Plus;
  if (row)
    return (
      <button type="button" className={actionRow} disabled={busy} onClick={go}>
        <ActionIcon icon={busy ? LoaderCircle : Icon} spin={busy} />
        <span className={actionWords}>{label}</span>
      </button>
    );
  return (
    <Button size={size} className={className} variant={to === "dropped" ? "secondary" : "primary"} disabled={busy} onClick={go}>
      <Icon className="size-[18px]" aria-hidden />
      {label}
    </Button>
  );
}

export function AutoRefresh({ every }: { every: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [every, router]);
  return null;
}

const LEVELS: [string, string][] = [
  ["undergraduate", "Bachelor's"],
  ["masters", "Master's"],
  ["phd", "PhD"],
];
const LOOKING: Record<string, string> = { undergraduate: "a bachelor's", masters: "a master's", phd: "a PhD" };
const inWords = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

// where and what to study: one line that says it, and a sheet to change it. saved straight to the profile; the agents
// read it on the next search
export function Preferences({ regions, degreeTypes, allRegions, spoken, level, maxRegions }: { regions: string[]; degreeTypes: string[]; allRegions: Record<string, string>; spoken: Record<string, string>; level: string | null; maxRegions: number }) {
  const [open, setOpen] = useState(false);
  const [lvl, setLvl] = useState<string>(level ?? "masters");
  const [sel, setSel] = useState<string[]>(regions);
  const [deg, setDeg] = useState<string[]>(degreeTypes);
  const [other, setOther] = useState("");
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const same = (a: string[], b: string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  const dirty = lvl !== (level ?? "masters") || !same(sel, regions) || !same(deg, degreeTypes);
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <div className={`${softClass} flex items-center gap-3.5 px-4 py-2 md:px-5`}>
      <ThingPic thing="globe" />
      <p className="min-w-0 flex-1 py-2 text-[16px] leading-[1.35]">
        {regions.length ? (
          <>
            Your agents look for <span className="font-semibold">{LOOKING[level ?? "masters"] ?? "a degree"}</span> in <span className="font-semibold">{inWords(regions.map((r) => spoken[r] ?? allRegions[r] ?? r))}</span>
          </>
        ) : (
          <span className="font-semibold">Say where you&apos;d like to study, and your agents start looking</span>
        )}
      </p>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="What to look for"
        description="Your agents search each place from its top schools down."
        trigger={
          <Button variant={regions.length ? "secondary" : "primary"}>{regions.length ? "Change" : "Choose"}</Button>
        }
      >
        <div className="space-y-6">
          <fieldset>
            <legend className="mb-2.5 text-[16.5px] font-semibold">Level</legend>
            <div className="flex flex-wrap gap-2">
              {LEVELS.map(([k, label]) => (
                <Chip
                  key={k}
                  on={lvl === k}
                  onClick={() => {
                    setLvl(k);
                    setDeg(deg.filter((d) => DEGREES[k].includes(d)));
                  }}
                >
                  {label}
                </Chip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2.5 text-[16.5px] font-semibold">
              Where{maxRegions < 9 ? <span className="font-normal text-muted">, up to {maxRegions} on your plan</span> : null}
            </legend>
            <div className="flex flex-wrap gap-2">
              {Object.entries(allRegions).map(([k, label]) => (
                <Chip key={k} on={sel.includes(k)} onClick={() => toggle(sel, setSel, k)}>
                  {label}
                </Chip>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2.5 text-[16.5px] font-semibold">Degrees you&apos;d consider</legend>
            <div className="flex flex-wrap items-center gap-2">
              {[...new Set([...DEGREES[lvl], ...deg])].map((d) => (
                <Chip key={d} on={deg.includes(d)} onClick={() => toggle(deg, setDeg, d)}>
                  {d}
                </Chip>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const v = other.trim();
                  if (v && !deg.includes(v)) setDeg([...deg, v]);
                  setOther("");
                }}
              >
                <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Add another" aria-label="Add another degree" className="h-10 w-36 rounded-full border-[1.5px] border-dashed border-soft-line bg-transparent px-4 text-[16px] outline-none focus:border-foreground" />
              </form>
            </div>
          </fieldset>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              size="lg"
              disabled={!dirty || saving || !sel.length}
              onClick={async () => {
                setSaving(true);
                const { ok, j } = await post("/api/profile/preferences", { regions: sel, degree_types: deg, study_level: lvl });
                setSaving(false);
                if (!ok) return toast.error(j.error ?? "Couldn't save");
                toast.success("Saved. Choose Find more to search these.");
                setOpen(false);
                router.refresh();
              }}
            >
              {saving ? "Saving…" : "Save"}
            </Button>
            {!sel.length && <span className="text-[15px] text-muted">Choose at least one place.</span>}
          </div>
        </div>
      </Sheet>
    </div>
  );
}

// "apply for this": the agents prepare a scholarship application like any other (you still sign it)
export function ApplyScholarship({ id, className = "" }: { id: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <Button
      size="lg"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const { ok, j } = await post(`/api/scholarships/${id}`);
        if (!ok) toast.error(j.error ?? "Couldn't start it");
        else {
          toast.success("Your agents are preparing this scholarship application");
          if (j.applicationId) router.push(`/applications/${j.applicationId}`);
        }
        setBusy(false);
        router.refresh();
      }}
    >
      {busy ? "Starting…" : "Prepare it for me"}
    </Button>
  );
}

// opt in: strong-fit scholarships are started automatically
export function AutoScholarships({ on }: { on: boolean }) {
  const [value, setValue] = useState(on);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <div className={`${softClass} px-4 md:px-5`}>
      <SwitchRow
        picture={<ThingPic thing="medal" />}
        title="Start the strong matches for me"
        detail="Your agents prepare each one as it's found. Nothing is sent until you sign."
        on={value}
        disabled={busy}
        onChange={async (next) => {
          setBusy(true);
          setValue(next);
          const { ok, j } = await post("/api/scholarships/settings", { auto: next });
          if (!ok) {
            setValue(!next);
            toast.error(j.error ?? "Couldn't change it");
          } else if (next) toast.success(j.started ? `Started ${j.started} scholarship application${j.started === 1 ? "" : "s"}` : "On. New strong matches start on their own");
          setBusy(false);
          router.refresh();
        }}
      />
    </div>
  );
}

// where the student is with a matched award: applying, applied, awarded (with what they won), not awarded, not for me.
// Counted in the tab's summary and in Ivyward's funded-admission numbers
export function FundingStatus({ id, status, amount }: { id: string; status: string | null; amount: number | null }) {
  const current = studentStatusOf(status);
  const [value, setValue] = useState<string>(current ?? "");
  const [won, setWon] = useState(amount ? String(amount) : "");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function save(next: string, amountUsd: number | null = null) {
    setBusy(true);
    const { ok, j } = await post(`/api/funding/${id}`, { status: next, amount_usd: amountUsd }, "PATCH");
    setBusy(false);
    if (!ok) {
      toast.error(j.error ?? "Couldn't save that");
      setValue(current ?? "");
      return;
    }
    if (next === "awarded") toast.success("Congratulations! Saved.");
    router.refresh();
  }
  return (
    <div className="grid gap-2">
      <Select
        aria-label="Where you are with this award"
        value={value}
        disabled={busy}
        onChange={(e) => {
          const next = e.target.value;
          setValue(next);
          if (next !== "awarded") void save(next);
        }}
      >
        <option value="" disabled>
          Where are you with it?
        </option>
        <option value="applying">I&apos;m applying</option>
        <option value="applied">I&apos;ve applied</option>
        <option value="awarded">I won it</option>
        <option value="not_awarded">I didn&apos;t win it</option>
        <option value="not_for_me">It&apos;s not for me</option>
        {current && <option value="undo">Clear</option>}
      </Select>
      {value === "awarded" && current !== "awarded" && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Math.round(Number(won.replace(/[^0-9.]/g, "")));
            void save("awarded", Number.isFinite(n) && n > 0 ? n : null);
          }}
        >
          <Input inputMode="numeric" value={won} onChange={(e) => setWon(e.target.value)} placeholder="How much, in US dollars" aria-label="Amount won, in US dollars" className="min-w-0 flex-1" />
          <Button size="lg" type="submit" disabled={busy}>
            Save
          </Button>
        </form>
      )}
    </div>
  );
}
