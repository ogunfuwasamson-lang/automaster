"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { CalendarDays, Check, FileUp, LoaderCircle, Mail, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonClass } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { chipClass, Tag } from "@/components/ui/chip";
import { uploadDocument } from "@/lib/upload-client";
import { READABLE_ACCEPT } from "@/lib/readable-file";
import { guessKind } from "@/lib/doc-kinds";
import { bigOf, placeOf, type Thing } from "@/lib/look-art";
import { SharpenCard } from "@/components/profile/sharpen-card";
import { WhatsAppChannel } from "@/components/growth/whatsapp-channel";
import { LinkWhatsApp, WhatsAppPreview, isLinked, type WaState } from "@/components/whatsapp/link-whatsapp";
import { SETUP } from "@/lib/setup-steps";
import { TERMS } from "@/lib/study-choices";

const LEVELS: [string, string, string, Thing][] = [
  ["undergraduate", "Bachelor's", "A first degree", "backpack"],
  ["masters", "Master's", "MSc, MA, MBA and similar", "cap"],
  ["phd", "PhD", "A doctorate", "book"],
];
// five screens, then the agents start: what, where, the first matches (with the documents ask: CV, transcript and
// certificate, now that there's a reason to give them), WhatsApp, and gmail and the calendar, so the agents can act for
// you. the transcript and certificate are asked for here because asked for later most people never added them (25 nov
// 2026: 12 of 20 applicants with a CV had no transcript, 11 neither). the rest (passport name, the profile chapters) is
// asked for when a form needs it (lib/kickoff): six screens of asks before anything to look at lost most people (nov
// 2026). gmail and the calendar come last, after the matches, and either can be skipped: without gmail an application
// waits whenever a school's site emails a code (founder's call, 24 nov 2026: ask for both in setup). WhatsApp comes after
// the matches, and can be skipped like the rest (founder, 23 dec 2026). whoever skips it is emailed
const STEPS = ["What you're applying for", "Where to study", "Your first matches", "WhatsApp", "Gmail and calendar"];
const { matches: MATCHES, whatsapp: WHATSAPP, connect: CONNECT } = SETUP;
const LAST = STEPS.length;
// fields people often choose, offered until they've named two
const OFTEN = ["Computer science", "Data science", "Business administration", "Finance", "Public health", "Engineering", "Economics", "Nursing", "Law", "International relations", "Psychology", "Marketing"];
// the places with a picture come first; the rest are words
const PLACES_SHOWN: [string, string][] = [["us", "United States"], ["uk", "United Kingdom"], ["canada", "Canada"], ["europe", "Europe"], ["australia_nz", "Australia and New Zealand"]];

const MAIL_NOTICE: Record<string, [string, boolean]> = {
  connected: ["Gmail is connected.", true],
  declined: ["You cancelled on Google's screen, so nothing was connected.", false],
  scope: ["Google didn't grant the Gmail permissions. Try again and leave each one ticked.", false],
  expired: ["That link expired. Try again.", false],
  error: ["Couldn't connect Gmail. Try again.", false],
  unavailable: ["Connecting Gmail isn't switched on yet. You can do it later in Settings.", false],
  down: ["Connecting Gmail isn't working on our side right now. We know, and we're on it. Try later in Settings.", false],
};
const CAL_NOTICE: Record<string, [string, boolean]> = {
  connected: ["Google Calendar is connected. Your closing dates are going on it now.", true],
  declined: ["You cancelled on Google's screen, so nothing was connected.", false],
  expired: ["That link expired. Try again.", false],
  error: ["Couldn't connect Google Calendar. Try again.", false],
  unavailable: ["Connecting a calendar isn't switched on yet. School events come as email invites instead.", false],
};

type Match = {
  programId: string;
  school: string;
  program: string;
  degree: string;
  country: string | null;
  region?: string | null;
  deadline: { date: string; round: string } | null;
  funding: "fully funded option" | "funding possible" | null;
  awards: number;
  tuition?: number | null;
  englishWaiver?: boolean;
};

async function save(body: Record<string, unknown>) {
  const res = await fetch("/api/profile/preferences", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn't save");
}

const chip = (on: boolean) => chipClass(on, "md");
const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
};
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });


export function Onboarding(props: {
  userId: string;
  initialStep: number;
  level: string | null;
  fields: string[];
  term: string | null;
  regions: string[];
  allRegions: Record<string, string>;
  maxRegions: number;
  docCount: number;
  hasCv: boolean;
  hasTranscript: boolean;
  hasCertificate: boolean;
  gmail: { available: boolean; email: string | null; active: boolean; composio: boolean; notice: string | null };
  calendar: { available: boolean; connected: boolean; notice: string | null };
  whatsapp: WaState;
  // the country, where WhatsApp is blocked there (lib/setup-steps): the step says so
  whatsappBlocked: string | null;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [wa, setWa] = useState<WaState>(props.whatsapp);
  const linked = isLinked(wa);
  const [step, setStep] = useState(Math.min(Math.max(props.initialStep, 1), LAST));
  const [busy, setBusy] = useState(false);
  const [level, setLevel] = useState(props.level ?? "");
  const [fields, setFields] = useState<string[]>(props.fields);
  const [fieldDraft, setFieldDraft] = useState("");
  const termLabel = (t: string | null) => (t ? t.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "");
  const [term, setTerm] = useState(termLabel(props.term) || "Fall 2027");
  const [regions, setRegions] = useState<string[]>(props.regions);
  const [uploaded, setUploaded] = useState<{ name: string; kind: string }[]>([]);
  const [uploading, setUploading] = useState<{ name: string; kind: string | null } | null>(null);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const kindFor = useRef<string | null>(null);
  const pick = (k: string | null) => {
    kindFor.current = k;
    file.current?.click();
  };
  const has = (k: string) => (k === "cv" ? props.hasCv : k === "transcript" ? props.hasTranscript : k === "degree_certificate" ? props.hasCertificate : false) || uploaded.some((u) => u.kind === k);
  // the three every application asks for, worded for the degree they're applying for (as lib/doc-checklist words them)
  const first = level === "undergraduate";
  const docSlots: { kind: string; label: string; why: string; alt: string; thing: Thing }[] = [
    { kind: "cv", label: "CV", why: "Most of every form fills in from it", alt: "No CV yet? A LinkedIn PDF works.", thing: "idcard" },
    { kind: "transcript", label: first ? "School results" : "Transcript", why: "Your grades, checked against what each school wants", alt: "Not out yet? Your statement of results works for now.", thing: "book" },
    first
      ? { kind: "degree_certificate", label: "School-leaving certificate", why: "WAEC, NECO, A-levels or your national exams", alt: "Results not out yet? Predicted grades from your school work for now.", thing: "cap" }
      : { kind: "degree_certificate", label: "Degree certificate", why: "Some forms won't go in without it", alt: "Still studying? A letter from your university with your finish date works for now.", thing: "cap" },
  ];
  const missingDocs = docSlots.filter((d) => !has(d.kind));

  // re-asked after each "sharpen" answer, which re-ranks them
  const refresh = () =>
    fetch("/api/onboarding/matches")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { matches?: Match[] } | null) => j && setMatches(j.matches ?? []))
      .catch(() => {});

  // each screen once, so People › Growth shows where people stop in setup (review P5/G7, lib/setup-funnel)
  const seen = useRef(new Set<number | string>());
  const mark = (s: number | string) => {
    if (seen.current.has(s)) return;
    seen.current.add(s);
    void fetch("/api/onboarding/seen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ step: s }), keepalive: true }).catch(() => null);
  };
  useEffect(() => mark(step), [step]);

  // the matches screen asks the library as soon as it opens (the regions were saved on the way in)
  useEffect(() => {
    if (step !== MATCHES) return;
    let live = true;
    setMatches(null);
    // someone who came from the public matcher skipped the first screen: their time zone is saved here instead
    void fetch("/api/profile/timezone", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ timezone: browserZone() }) }).catch(() => null);
    fetch("/api/onboarding/matches")
      .then((r) => (r.ok ? r.json() : { matches: [] }))
      .then((j: { matches?: Match[] }) => live && setMatches(j.matches ?? []))
      .catch(() => live && setMatches([]));
    return () => {
      live = false;
    };
  }, [step]);

  async function next(body?: Record<string, unknown>) {
    if (body) {
      setBusy(true);
      try {
        await save(body);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't save");
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    setStep((s) => Math.min(s + 1, LAST));
  }

  // setup's done: the agents start (the request outlives the page change) and the dashboard takes over
  async function start() {
    setBusy(true);
    mark("done");
    await fetch("/api/onboarding/kickoff", { method: "POST", keepalive: true }).catch(() => null);
    router.push("/dashboard?welcome=1");
  }

  // kind: what the applicant said the file is; null means work it out from the name (the intake agent checks it)
  async function onFiles(list: FileList | null, kind: string | null) {
    if (!list?.length) return;
    for (const f of Array.from(list)) {
      setUploading({ name: f.name, kind });
      const k = kind ?? guessKind(f.name, uploaded.length + props.docCount);
      const err = await uploadDocument(props.userId, f, k);
      if (err) toast.error(err);
      else setUploaded((u) => [...u, { name: f.name, kind: k }]);
    }
    setUploading(null);
    if (file.current) file.current.value = "";
  }

  const addField = () => {
    const v = fieldDraft.trim();
    if (v && !fields.includes(v) && fields.length < 8) setFields([...fields, v]);
    setFieldDraft("");
  };

  const addOften = (f: string) => fields.length < 8 && !fields.includes(f) && setFields([...fields, f]);
  const flip = (k: string) => setRegions(regions.includes(k) ? regions.filter((r) => r !== k) : regions.length >= props.maxRegions ? [...regions.slice(1), k] : [...regions, k]);
  const everywhere = Object.keys(props.allRegions);
  const others = everywhere.filter((k) => !PLACES_SHOWN.some(([x]) => x === k));
  const missingWords = missingDocs.map((d) => d.label.toLowerCase().replace(/^cv$/, "CV"));

  return (
    <div className="app-page min-h-dvh bg-background">
      <header className="glass sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center gap-4 px-5 lg:h-[76px]">
          <Wordmark href="/dashboard" />
          {/* how far along: a line for each screen, the done ones open again */}
          <ol aria-label="Setting up" className="mx-auto hidden items-center gap-2 md:flex">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i + 1 === step ? "step" : undefined}>
                <button type="button" disabled={i + 1 >= step} onClick={() => setStep(i + 1)} aria-label={`${s}${i + 1 < step ? ", done" : ""}`} title={s} className="group grid h-10 place-items-center">
                  <span className={`block h-[5px] w-14 rounded-full transition-colors ${i + 1 <= step ? "bg-foreground" : "bg-soft-line"} ${i + 1 < step ? "group-hover:opacity-60" : ""}`} />
                </button>
              </li>
            ))}
          </ol>
          <a
            href="/dashboard"
            onClick={() => {
              // leaving setup early still starts the agents on what they have
              void fetch("/api/onboarding/kickoff", { method: "POST", keepalive: true }).catch(() => null);
              mark("skipped");
            }}
            className="ml-auto inline-flex min-h-11 items-center rounded-full px-3 text-[15.5px] font-semibold text-muted hover:text-foreground md:ml-0"
          >
            Finish later
          </a>
        </div>
        <div className="flex gap-1.5 px-5 pb-3 md:hidden" role="img" aria-label={`Step ${step} of ${LAST}: ${STEPS[step - 1]}`}>
          {STEPS.map((s, i) => (
            <span key={s} className={`h-[5px] flex-1 rounded-full ${i + 1 <= step ? "bg-foreground" : "bg-soft-line"}`} />
          ))}
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-[1120px] px-5 pb-10 pt-4 md:pt-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.section key={step} initial={reduce ? false : { opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={reduce ? undefined : { opacity: 0, x: -24 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>
            {step === 1 && (
              <>
                <Head title="What are you applying for?" />
                <div className="grid grid-cols-3 gap-2.5 md:gap-4" role="group" aria-label="Level">
                  {LEVELS.map(([k, label, hint, thing]) => {
                    const on = level === k;
                    return (
                      <button key={k} type="button" aria-pressed={on} onClick={() => setLevel(k)} className={`group flex min-h-[172px] flex-col items-center rounded-[24px] px-2 pb-4 pt-5 text-center transition-colors md:min-h-[236px] md:rounded-[28px] md:pb-6 md:pt-7 ${on ? "bg-[#8b2443] text-white" : "bg-soft hover:bg-soft-line/60"}`}>
                        <span className="flex flex-1 items-center">
                          <img src={bigOf(thing)} alt="" className={`h-[84px] w-auto max-w-[96px] object-contain transition-transform duration-200 md:h-[126px] md:max-w-[170px] ${on ? "-rotate-6 scale-105" : "group-hover:-translate-y-1"}`} />
                        </span>
                        <span className="mt-3 text-[17px] font-[650] leading-tight md:text-[20px]">{label}</span>
                        <span className={`mt-1 hidden text-[15.5px] md:block ${on ? "text-white/85" : "text-muted"}`}>{hint}</span>
                      </button>
                    );
                  })}
                </div>
                <h2 className="mt-9 text-[20px] font-[650]">In which fields?</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {fields.map((f) => (
                    <button key={f} type="button" onClick={() => setFields(fields.filter((x) => x !== f))} aria-label={`Remove ${f}`} className={chip(true)}>
                      {f}
                      <X className="size-4" aria-hidden />
                    </button>
                  ))}
                  {fields.length < 2 &&
                    OFTEN.filter((f) => !fields.includes(f)).map((f) => (
                      <button key={f} type="button" onClick={() => addOften(f)} className={chip(false)}>
                        {f}
                      </button>
                    ))}
                </div>
                <form
                  className="mt-3 flex max-w-[520px] items-center gap-1.5 rounded-full bg-soft p-1.5 pl-5 [--quiet:var(--surface)] focus-within:shadow-[inset_0_0_0_2px_var(--foreground)]"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addField();
                  }}
                >
                  <input value={fieldDraft} onChange={(e) => setFieldDraft(e.target.value)} aria-label="Another field" placeholder={fields.length ? "Add another" : "Or type your own"} className="min-w-0 flex-1 bg-transparent text-[16.5px] outline-none placeholder:text-muted" />
                  <Button type="submit" variant={fieldDraft.trim() ? "primary" : "secondary"}>
                    Add
                  </Button>
                </form>
                <h2 className="mt-9 text-[20px] font-[650]">Starting when?</h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {TERMS.map((t) => (
                    <button key={t} type="button" onClick={() => setTerm(t)} className={chip(term === t)} aria-pressed={term === t}>
                      {t}
                    </button>
                  ))}
                </div>
                <Foot>
                  <Button size="lg" disabled={!level || busy} onClick={() => next({ study_level: level, target_term: term.toLowerCase().replace(" ", "-"), timezone: browserZone(), ...(fields.length ? { fields } : {}) })}>
                    {busy ? "Saving…" : "Continue"}
                  </Button>
                </Foot>
              </>
            )}

            {step === 2 && (
              <>
                <Head title="Where would you like to study?" text={props.maxRegions < everywhere.length ? `Your plan covers ${props.maxRegions} place${props.maxRegions > 1 ? "s" : ""}.` : "Pick as many as you like."} />
                <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4" role="group" aria-label="Places">
                  {PLACES_SHOWN.filter(([k]) => everywhere.includes(k)).map(([k, label]) => (
                    <PlaceTile key={k} label={label} on={regions.includes(k)} ground={placeOf(k)!.ground} onClick={() => flip(k)}>
                      <img src={placeOf(k)!.picture} alt="" className="absolute inset-0 -z-10 size-full object-cover object-bottom" />
                    </PlaceTile>
                  ))}
                  {props.maxRegions >= everywhere.length && (
                    <PlaceTile label="Anywhere" on={regions.length >= everywhere.length} ground="#5c3f8c" onClick={() => setRegions(regions.length >= everywhere.length ? [] : everywhere)}>
                      <img src={bigOf("globe")} alt="" className="absolute -bottom-3 right-2 -z-10 h-[116px] w-auto md:right-5 md:h-[168px]" />
                    </PlaceTile>
                  )}
                </div>
                {others.length > 0 && (
                  <>
                    <h2 className="mt-9 text-[20px] font-[650]">Or further afield</h2>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {others.map((k) => (
                        <button key={k} type="button" aria-pressed={regions.includes(k)} onClick={() => flip(k)} className={chip(regions.includes(k))}>
                          {props.allRegions[k]}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                <Foot onBack={() => setStep(1)}>
                  <Button size="lg" disabled={!regions.length || busy} onClick={() => next({ regions })}>
                    {busy ? "Saving…" : !regions.length ? "Pick a place" : regions.length === 1 ? "Continue with 1 place" : `Continue with ${regions.length} places`}
                  </Button>
                </Foot>
              </>
            )}

            {step === MATCHES && (
              <>
                <Head
                  thing="telescope"
                  title={matches && !matches.length ? "Your agents are ready to search" : "Your first matches"}
                  text={matches && !matches.length ? "Nothing we've already checked fits your field exactly, so they start from scratch. The first programmes arrive within the hour." : "Already checked on the schools' own pages. More arrive every morning."}
                />
                {matches === null ? (
                  <p className="flex items-center gap-3 rounded-[26px] bg-soft p-6 text-[16.5px]" role="status">
                    <LoaderCircle className="size-5 animate-spin" aria-hidden /> Finding programmes that fit you
                  </p>
                ) : matches.length ? (
                  <ul className="grid gap-3 md:grid-cols-2">
                    {matches.map((m) => (
                      <MatchCard key={m.programId} m={m} />
                    ))}
                  </ul>
                ) : null}

                <div className="mt-4 empty:hidden">
                  <SharpenCard onAnswered={refresh} />
                </div>

                <section aria-label="Your documents" className="mt-10">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <h2 className="font-serif text-[30px] leading-[1.06] md:text-[38px]">{missingDocs.length ? "Now, your papers" : "Your papers are in"}</h2>
                      <p className="mt-2 max-w-[56ch] text-[16.5px] leading-[1.4] text-muted">Your agents read them, work out how well you fit, and fill in your forms. PDF, Word or a clear photo. Only you and they can see them.</p>
                    </div>
                    <p className="shrink-0 text-[16px] font-semibold tabular text-muted max-sm:hidden">
                      {docSlots.length - missingDocs.length} of {docSlots.length}
                    </p>
                  </div>
                  <ul className="mt-5 grid gap-3 md:grid-cols-3">
                    {docSlots.map((d) => {
                      const done = has(d.kind);
                      const busyHere = uploading?.kind === d.kind;
                      const files = uploaded.filter((u) => u.kind === d.kind);
                      return (
                        <li key={d.kind} className="flex min-w-0 flex-col items-start rounded-[26px] bg-soft p-5 [--quiet:var(--surface)] max-md:grid max-md:grid-cols-[64px_minmax(0,1fr)] max-md:gap-x-4 max-md:gap-y-4 md:p-6">
                          <img src={bigOf(d.thing)} alt="" className="h-[58px] w-[64px] shrink-0 object-contain md:mb-4 md:h-[88px] md:w-auto" />
                          <div className="min-w-0 md:flex-1 md:pb-5">
                            <p className="text-[18px] font-[650] leading-[1.25]">{d.label}</p>
                            <p className="mt-0.5 text-[15.5px] leading-[1.35] text-muted">{d.why}</p>
                            {files.length ? (
                              <ul className="mt-1">
                                {files.map((u, i) => (
                                  <li key={`${u.name}-${i}`} className="truncate text-[15px] text-go">
                                    {u.name}
                                  </li>
                                ))}
                              </ul>
                            ) : !done ? (
                              <p className="mt-1.5 text-[15px] leading-[1.35] max-md:hidden">{d.alt}</p>
                            ) : null}
                          </div>
                          <Button variant={done ? "secondary" : "primary"} disabled={!!uploading} onClick={() => pick(d.kind)} className="max-md:col-span-2 max-md:w-full">
                            {busyHere ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : done ? <Check className="size-[18px] text-go" strokeWidth={3} aria-hidden /> : null}
                            {busyHere ? "Adding…" : done ? "Add a page" : "Add it"}
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                  <button type="button" disabled={!!uploading} onClick={() => pick(null)} className="mt-3 inline-flex min-h-11 items-center gap-2.5 text-left text-[16px] font-semibold hover:underline disabled:opacity-50">
                    <FileUp className="size-5 shrink-0" aria-hidden /> Add something else: test scores, awards, a reference
                  </button>
                  {uploaded.some((u) => !docSlots.some((d) => d.kind === u.kind)) ? (
                    <ul className="mt-1 space-y-1">
                      {uploaded
                        .filter((u) => !docSlots.some((d) => d.kind === u.kind))
                        .map((u, i) => (
                          <li key={`${u.name}-${i}`} className="flex items-center gap-2 text-[16px]">
                            <Check className="size-4 text-go" strokeWidth={3} aria-hidden />
                            <span className="truncate">{u.name}</span>
                          </li>
                        ))}
                    </ul>
                  ) : null}
                  <input ref={file} type="file" multiple accept={READABLE_ACCEPT} className="hidden" onChange={(e) => onFiles(e.target.files, kindFor.current)} />
                </section>

                <WhatsAppChannel variant="compact" className="mt-7" />

                <Foot
                  onBack={() => setStep(2)}
                  note={missingDocs.length ? `Without your ${missingWords.join(", ").replace(/, ([^,]*)$/, " and $1")}, your applications stop until you add ${missingDocs.length === 1 ? "it" : "them"}.` : undefined}
                >
                  <Button
                    size="lg"
                    variant={missingDocs.length ? "secondary" : "primary"}
                    disabled={busy || !!uploading}
                    onClick={() => {
                      // the agents start on the shortlist now, while WhatsApp, gmail and the calendar are linked (safe
                      // to call again)
                      void fetch("/api/onboarding/kickoff", { method: "POST", keepalive: true }).catch(() => null);
                      setStep(WHATSAPP);
                    }}
                  >
                    {missingDocs.length ? (missingDocs.length === 1 ? "Add it later" : "Add them later") : "Continue"}
                  </Button>
                </Foot>
              </>
            )}

            {step === WHATSAPP && (
              <>
                <Head thing="handset" title="Link your WhatsApp" text="Your agents message you when something needs you. Reply to ask anything, or send a paper straight from your phone." />
                <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
                  <LinkWhatsApp state={wa} onChange={setWa} />
                  <WhatsAppPreview className="hidden lg:block" />
                </div>
                <Foot onBack={() => setStep(MATCHES)} note={linked ? undefined : `${props.whatsappBlocked ? `WhatsApp is blocked in ${props.whatsappBlocked}. ` : ""}Without it, your agents email you. You can link it later in Settings.`}>
                  {linked ? (
                    <Button size="lg" onClick={() => setStep(CONNECT)}>
                      Continue
                    </Button>
                  ) : (
                    <Button
                      size="lg"
                      variant={wa.sent?.failed || props.whatsappBlocked ? "primary" : "secondary"}
                      onClick={() => {
                        // written down, so nobody asks them again by email (lib/broadcast)
                        void fetch("/api/whatsapp", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "email_instead" }) }).catch(() => null);
                        setStep(CONNECT);
                      }}
                    >
                      Skip for now
                    </Button>
                  )}
                </Foot>
              </>
            )}

            {step === CONNECT && <Connect gmail={props.gmail} calendar={props.calendar} busy={busy} onStart={start} onBack={() => setStep(WHATSAPP)} />}
          </motion.section>
        </AnimatePresence>
      </main>
    </div>
  );
}

// ---- the pieces of a screen ----

function Head({ title, text, thing }: { title: string; text?: string; thing?: Thing }) {
  return (
    <div className="mb-6 flex items-center justify-between gap-5 md:mb-8">
      <div className="min-w-0">
        <h1 className="max-w-[16ch] text-balance font-serif text-[38px] leading-[1.03] lg:text-[58px]">{title}</h1>
        {text ? <p className="mt-3 max-w-[48ch] text-pretty text-[17px] leading-[1.4] text-muted lg:text-[19px]">{text}</p> : null}
      </div>
      {thing ? <img src={bigOf(thing)} alt="" className="h-[96px] w-auto max-w-[110px] shrink-0 object-contain md:h-[170px] md:max-w-[240px]" /> : null}
    </div>
  );
}

// the way on, always in reach: it stays at the bottom of the screen
function Foot({ children, onBack, note }: { children: ReactNode; onBack?: () => void; note?: string }) {
  return (
    <div className="sticky bottom-0 z-20 -mx-5 mt-10 bg-background/95 px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3.5 backdrop-blur">
      {note ? <p className="mb-3 max-w-[64ch] text-[15.5px] leading-[1.4] text-muted">{note}</p> : null}
      <div className="flex items-center gap-2 max-sm:[&>button:last-child]:flex-1">
        {onBack ? (
          <Button size="lg" variant="ghost" onClick={onBack} className="!px-5">
            Back
          </Button>
        ) : null}
        {children}
      </div>
    </div>
  );
}

function PlaceTile({ label, on, ground, onClick, children }: { label: string; on: boolean; ground: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} style={{ background: ground }} className={`relative isolate flex min-h-[142px] items-start justify-between gap-2 overflow-hidden rounded-[24px] p-4 text-left text-white transition-opacity md:min-h-[200px] md:rounded-[28px] md:p-5 ${on ? "" : "opacity-[0.72] hover:opacity-100"}`}>
      {children}
      <span className="text-[17px] font-[650] leading-[1.15] md:text-[20px]">{label}</span>
      <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full ${on ? "bg-white text-[#14111c]" : "border-2 border-white/80"}`}>
        {on ? <Check className="size-[18px]" strokeWidth={3} /> : null}
      </span>
      {on ? <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] border-4 border-foreground" /> : null}
    </button>
  );
}

// a programme already checked that fits what they've just said, with the place it's in
function MatchCard({ m }: { m: Match }) {
  const at = placeOf(m.region);
  return (
    <li className="flex gap-4 rounded-[26px] bg-soft p-3.5 md:p-4">
      <span style={{ background: at?.ground ?? "#5c3f8c" }} className="relative grid h-[92px] w-[92px] shrink-0 place-items-center overflow-hidden rounded-[18px] md:h-auto md:w-[116px]">
        {at ? <img src={at.picture} alt="" className="absolute inset-0 size-full object-cover object-[72%_100%]" /> : <img src={bigOf("globe")} alt="" className="h-[74px] w-auto" />}
      </span>
      <div className="min-w-0 flex-1 py-1.5">
        <p className="font-serif text-[21px] leading-[1.1]">{m.school}</p>
        <p className="mt-1 text-[15.5px] leading-[1.35] text-muted">
          {m.program}
          {m.country ? `, ${m.country}` : ""}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <Tag>{m.deadline ? `Closes ${day(m.deadline.date)}` : "Date being checked"}</Tag>
          {m.funding && <Tag tone="go">{m.funding === "fully funded option" ? "Can be fully funded" : "Funding possible"}</Tag>}
          {m.awards ? <Tag>{`${m.awards} scholarship${m.awards > 1 ? "s" : ""}`}</Tag> : null}
          {m.tuition ? <Tag>About ${Math.round(m.tuition / 1000)}k tuition</Tag> : m.tuition === 0 ? <Tag tone="go">No tuition</Tag> : null}
          {m.englishWaiver ? <Tag tone="go">English letter accepted</Tag> : null}
        </div>
      </div>
    </li>
  );
}

// the last screen: gmail (codes from schools' sites, sending as you, replies) and google calendar (closing dates and
// school events). both go through google's own screen and come back here (api/mail/callback, api/calendar/callback)
function Connect({ gmail, calendar, busy, onStart, onBack }: { gmail: { available: boolean; email: string | null; active: boolean; composio: boolean; notice: string | null }; calendar: { available: boolean; connected: boolean; notice: string | null }; busy: boolean; onStart: () => void; onBack: () => void }) {
  const mailDone = gmail.active || !gmail.available;
  const calDone = calendar.connected || !calendar.available;
  const done = mailDone && calDone;
  const mn = gmail.notice ? MAIL_NOTICE[gmail.notice] : null;
  const cn = calendar.notice ? CAL_NOTICE[calendar.notice] : null;
  const note = (n: [string, boolean] | null) => (n ? <p role="status" className={`mt-3 text-[16px] font-semibold ${n[1] ? "text-go" : "text-stop"}`}>{n[0]}</p> : null);
  const box = "flex flex-col rounded-[28px] bg-soft p-6 [--quiet:var(--surface)] md:p-8";
  const connected = (
    <p className="mt-auto inline-flex items-center gap-2 pt-6 text-[17px] font-[650] text-go">
      <Check className="size-5" strokeWidth={3} aria-hidden /> Connected
    </p>
  );
  return (
    <>
      <Head title="Let your agents help you there too" text="A minute on Google's screens. You can disconnect either one in Settings." />
      <div className="grid gap-4 md:grid-cols-2">
        <section className={box} aria-label="Gmail">
          <img src={bigOf("envelope")} alt="" className="h-[84px] w-auto self-start md:h-[112px]" />
          <h2 className="mt-5 font-serif text-[28px] leading-[1.06]">Gmail</h2>
          {gmail.active && gmail.email ? <p className="mt-1 text-[16px] font-medium [overflow-wrap:anywhere]">{gmail.email}</p> : null}
          <p className="mt-2 text-[16.5px] leading-[1.45] text-muted">Your agents read the codes schools send, send the emails you approve, and show you the replies. They never delete or change anything.</p>
          {note(mn)}
          {gmail.active ? (
            connected
          ) : gmail.available ? (
            <div className="mt-auto pt-6">
              {gmail.email ? <p className="mb-3 text-[16px] font-semibold text-stop">{gmail.email} needs connecting again.</p> : null}
              {/* a plain link, not next's <Link>: a prefetch would start a connection (api/mail/connect) */}
              <a href="/api/mail/connect?next=/onboarding" className={buttonClass("primary", "lg", "w-full")}>
                <Mail className="size-5" aria-hidden /> Connect Gmail
              </a>
              {gmail.composio ? (
                <p className="mt-3 text-[15px] leading-[1.4] text-muted">
                  Google shows the name <span className="font-semibold text-foreground">Composio</span>, the service Ivyward connects with. Leave every permission ticked.
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-auto pt-6 text-[16px] text-muted">It isn&apos;t switched on yet. Until it is, drafts open in your own email.</p>
          )}
        </section>

        <section className={box} aria-label="Google Calendar">
          <img src={bigOf("calendar")} alt="" className="h-[84px] w-auto self-start md:h-[112px]" />
          <h2 className="mt-5 font-serif text-[28px] leading-[1.06]">Google Calendar</h2>
          <p className="mt-2 text-[16.5px] leading-[1.45] text-muted">Every closing date, webinar and interview goes on it, with reminders. Ivyward only changes the events it added.</p>
          {note(cn)}
          {calendar.connected ? (
            connected
          ) : calendar.available ? (
            <a href={`/api/calendar/connect?then=${encodeURIComponent(`/onboarding?step=${CONNECT}`)}`} className={buttonClass("secondary", "lg", "mt-auto w-full")}>
              <CalendarDays className="size-5" aria-hidden /> Connect Google Calendar
            </a>
          ) : (
            <p className="mt-auto pt-6 text-[16px] text-muted">It isn&apos;t switched on yet, so school events come as email invites.</p>
          )}
        </section>
      </div>
      <Foot onBack={onBack} note={mailDone ? undefined : "Without Gmail, an application stops each time a school emails a code, until you add that email in Messages."}>
        <Button size="lg" variant={done ? "primary" : "secondary"} disabled={busy} onClick={onStart}>
          {busy ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : null}
          {busy ? "Waking your agents…" : done ? "Start my agents" : "Skip, and start my agents"}
        </Button>
      </Foot>
    </>
  );
}
