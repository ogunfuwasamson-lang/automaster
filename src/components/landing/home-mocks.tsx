import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, Camera, Check, ChevronLeft, Lock, Mic, PenLine, Phone, Plus, Reply, Video } from "lucide-react";
import { Mark } from "@/components/wordmark";

// the homepage's product pictures: Ada, admitted to Kingsbridge, moving from Lagos to Toronto (fictional schools,
// as everywhere on the landing page). drawn in the site's own tokens, so they follow the light and dark themes.

const LIFT = "shadow-[0_2px_4px_rgb(9_9_11/0.04),0_40px_80px_-44px_rgb(9_9_11/0.4)] dark:shadow-[0_0_0_1px_rgb(255_255_255/0.04),0_40px_80px_-40px_rgb(0_0_0/0.9)]";

const TINT = {
  brand: "bg-brand/10 text-brand",
  go: "bg-go/10 text-go",
  signal: "bg-signal/10 text-signal",
  ink: "bg-neutral-100 text-foreground dark:bg-neutral-800",
} as const;
type Tint = keyof typeof TINT;

// a small card that hangs off a picture's corner
export function Chip({ icon, tint, title, sub, className = "" }: { icon: ReactNode; tint: Tint; title: string; sub: string; className?: string }) {
  return (
    <div aria-hidden className={`absolute z-10 flex items-center gap-3 rounded-[14px] border border-line bg-surface py-2.5 pl-2.5 pr-4 text-left shadow-[0_18px_40px_-18px_rgb(9_9_11/0.3)] ${className}`}>
      <span className={`grid size-9 shrink-0 place-items-center rounded-[10px] ${TINT[tint]}`}>{icon}</span>
      <span className="leading-tight">
        <span className="block text-[14px] font-semibold">{title}</span>
        <span className="mt-0.5 block text-[12.5px] text-muted">{sub}</span>
      </span>
    </div>
  );
}

function Dots() {
  return (
    <span className="flex gap-1.5" aria-hidden>
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-2.5 rounded-full bg-neutral-300 dark:bg-neutral-700" />
      ))}
    </span>
  );
}

function Flaps({ digits, big = false }: { digits: string; big?: boolean }) {
  return (
    <span className="flex gap-1" aria-hidden>
      {digits.split("").map((d, i) => (
        <span
          key={i}
          className={`inline-flex items-center justify-center rounded-md bg-white/10 font-serif shadow-[inset_0_-1px_0_rgb(255_255_255/0.06)] ${big ? "h-[50px] w-9 text-[32px]" : "h-[42px] w-[30px] text-[27px] sm:h-[46px] sm:w-[34px] sm:text-[30px]"}`}
        >
          {d}
        </span>
      ))}
    </span>
  );
}

function Status({ tone, children }: { tone: "signal" | "go" | "later"; children: ReactNode }) {
  const cls = tone === "signal" ? TINT.signal : tone === "go" ? TINT.go : "bg-neutral-100 text-muted dark:bg-neutral-800";
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{children}</span>;
}

// ---------- the hero: the home screen once you're admitted ----------

const FEED = [
  ["Found flights to Toronto, from $768", "The lowest this week", "06:10"],
  ["Found 2 scholarships for admitted students", "Both close in January", "05:40"],
  ["Wrote your email to your manager", "Waiting for you to send it", "Yesterday"],
];

const TRACKS: [string, "signal" | "go" | "later", string, string][] = [
  ["Money", "signal", "Needs you", "$27,000 a year to find"],
  ["Visa", "signal", "Needs you", "Apply by 8 Dec"],
  ["Travel", "go", "On track", "Fares from $768"],
  ["Settling in", "later", "Later", "Your guide by 3 Mar"],
];

export function DashboardShot() {
  return (
    <div
      role="img"
      aria-label="Ivyward's home screen once you're admitted: your move to Toronto counting down, the one thing to do this week, and what your agents did"
      className="relative overflow-hidden rounded-[20px] border border-line bg-surface shadow-[0_2px_4px_rgb(9_9_11/0.04),0_50px_100px_-50px_rgb(9_9_11/0.45)] dark:shadow-[0_0_0_1px_rgb(255_255_255/0.04),0_50px_100px_-40px_rgb(0_0_0/0.9)]"
    >
      <div className="flex h-10 items-center gap-3.5 border-b border-line bg-neutral-50 px-4 sm:h-11 dark:bg-neutral-900">
        <span className="hidden sm:block">
          <Dots />
        </span>
        <span className="mx-auto flex h-7 w-full max-w-[360px] items-center justify-center gap-1.5 rounded-lg text-[12px] text-muted sm:border sm:border-line sm:bg-surface sm:text-[12.5px]">
          <Lock className="size-3" aria-hidden /> tryivyward.com<span className="hidden sm:inline">/dashboard</span>
        </span>
        <span className="hidden w-14 sm:block" />
      </div>
      <div className="flex flex-col gap-4 bg-background p-3.5 text-left sm:gap-5 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-serif text-[25px] leading-tight sm:text-[32px]">Good morning, Ada.</p>
            <p className="mt-1 text-[13.5px] text-muted sm:mt-1.5 sm:text-[15px]">Toronto in 103 days. Apply for your visa by 8 Dec.</p>
          </div>
          <span className="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[13px] text-muted md:inline-flex">
            <span className="size-[7px] rounded-full bg-go" /> Your agents are on 3 tasks
          </span>
        </div>
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-x-7 gap-y-3.5 bg-board p-4 text-white sm:px-6 sm:py-5">
            <div>
              <p className="font-mono text-[10px] tracking-[0.16em] text-neutral-400 sm:text-[10.5px]">YOUR MOVE</p>
              <p className="mt-1 font-serif text-[24px] leading-tight sm:text-[30px]">Lagos to Toronto</p>
              <p className="mt-0.5 text-[12px] text-neutral-300 sm:text-[13px]">Land by 17 Mar · First class 26 Mar</p>
            </div>
            <div className="flex items-end gap-2.5">
              <Flaps digits="103" />
              <span className="pb-1 text-[12px] text-neutral-300 sm:text-[13px]">days to go</span>
            </div>
            <span className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-white px-3.5 text-[13px] font-semibold text-neutral-950 sm:h-10 sm:px-4 sm:text-[14px]">
              <span className="sm:hidden">Your plan</span>
              <span className="hidden sm:inline">Your whole plan</span>
              <ArrowRight className="size-3.5" aria-hidden />
            </span>
          </div>
          <div className="grid gap-5 p-3.5 sm:p-6 md:grid-cols-[1.15fr_1fr] md:gap-7">
            <div className="flex flex-col gap-2.5">
              <p className="text-[10.5px] font-semibold tracking-[0.14em] text-muted sm:text-[11px]">THIS WEEK</p>
              <div className="flex flex-col gap-2 rounded-[14px] border border-line p-3.5 sm:px-[18px] sm:py-4">
                <p className="flex gap-3 text-[11.5px] sm:text-[12px]">
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <span className="size-1.5 rounded-full bg-brand" /> You
                  </span>
                  <span className="font-bold text-signal">By Tue 8 Dec</span>
                  <span className="text-muted">Visa</span>
                </p>
                <p className="text-[15.5px] font-semibold leading-snug sm:text-[17px]">Apply for the study permit online</p>
                <p className="text-[12.5px] text-muted sm:text-[13.5px]">About 8 weeks to decide after your appointment, and about 4 for a slot.</p>
                <span className="inline-flex h-9 items-center gap-1.5 self-start rounded-[10px] bg-ink px-3.5 text-[13px] font-semibold text-on-ink">
                  Open the official page <ArrowUpRight className="size-3" aria-hidden />
                </span>
              </div>
            </div>
            <div>
              <p className="mb-1 text-[10.5px] font-semibold tracking-[0.14em] text-muted sm:text-[11px]">YOUR AGENTS DID</p>
              {FEED.map(([t, s, w], i) => (
                <div key={t} className={`flex gap-3 py-2 ${i < FEED.length - 1 ? "border-b border-line" : ""} ${i === 0 ? "hidden sm:flex" : ""}`}>
                  <span className="flex-1">
                    <span className="block text-[13.5px] font-medium sm:text-[14px]">{t}</span>
                    <span className="block text-[12px] text-muted sm:text-[12.5px]">{s}</span>
                  </span>
                  <span className="text-[11.5px] text-muted sm:text-[12px]">{w}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="hidden gap-px border-t border-line bg-line sm:grid sm:grid-cols-2 lg:grid-cols-4">
            {TRACKS.map(([name, tone, label, line]) => (
              <div key={name} className="bg-surface px-6 py-3.5">
                <p className="flex items-center justify-between text-[13px] font-semibold">
                  {name} <Status tone={tone}>{label}</Status>
                </p>
                <p className="mt-1 font-serif text-[18px]">{line}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- 01: an application form, filled in ----------

const FIELDS = [
  ["Undergraduate university", "Eastgate University"],
  ["Degree", "BSc Economics"],
  ["Grade point average", "4.21 out of 5"],
  ["Transcript", "transcript.pdf"],
];

export function ApplicationShot() {
  return (
    <div className="relative pb-12 sm:pl-9">
      <div
        role="img"
        aria-label="Kingsbridge University's graduate application, page 3 of 5, filled in by Ivyward: every field checked"
        className={`overflow-hidden rounded-[18px] border border-line bg-surface ${LIFT}`}
      >
        <div className="flex h-11 items-center gap-3 border-b border-line bg-neutral-50 px-4 text-[12.5px] text-muted sm:text-[13px] dark:bg-neutral-900">
          <span className="hidden sm:block">
            <Dots />
          </span>
          <span className="hidden sm:inline">Graduate application · </span>Kingsbridge University
          <span className="ml-auto sm:hidden">Page 3 of 5</span>
        </div>
        <div className="flex flex-col gap-3 p-4 pb-6 text-[14px] sm:p-6">
          <p className="flex items-center justify-between">
            <span className="font-semibold">Education</span>
            <span className="hidden text-[12.5px] text-muted sm:inline">Page 3 of 5</span>
          </p>
          {FIELDS.map(([k, v], i) => (
            <div key={k} className={`grid gap-1 sm:grid-cols-[180px_1fr] sm:items-center sm:gap-4 ${i === 3 ? "hidden sm:grid" : ""}`}>
              <span className="text-[12px] text-muted sm:text-[14px]">{k}</span>
              <span className="flex h-10 items-center justify-between rounded-[9px] border border-line px-3">
                {v} <Check className="size-4 text-go" strokeWidth={2.6} aria-hidden />
              </span>
            </div>
          ))}
          <div className="mt-1.5">
            <p className="flex justify-between text-[12.5px] sm:text-[13px]">
              <span className="font-semibold">Ivyward is filling page 3 of 5</span>
              <span className="text-muted">62%</span>
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
              <span className="block h-full w-[62%] bg-go" />
            </div>
          </div>
        </div>
      </div>
      <Chip className="bottom-0 left-3 sm:left-0" tint="brand" icon={<PenLine className="size-4" aria-hidden />} title="Packet signed by you" sub="Nothing went before this" />
    </div>
  );
}

// ---------- 02: offers compared, and the money still to find ----------

function Offer({ name, tag, amount, reply, best }: { name: string; tag: string; amount: string; reply: string; best?: boolean }) {
  return (
    <div className={`rounded-2xl bg-surface p-3.5 sm:px-5 sm:py-[18px] ${best ? "border-[1.5px] border-brand" : "border border-line"}`}>
      <p className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <span className="order-2 font-serif text-[19px] sm:order-1 sm:text-[21px]">{name}</span>
        <span className={`order-1 sm:order-2 ${best ? "rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand" : "text-[11px] font-semibold text-muted sm:hidden"}`}>{tag}</span>
      </p>
      <p className="mt-2.5 text-[11.5px] text-muted sm:mt-3 sm:text-[12.5px]">A year after aid</p>
      <p className="text-[20px] font-bold tracking-tight sm:text-[22px]">{amount}</p>
      <p className={`mt-1 text-[12px] font-semibold sm:text-[13px] ${best ? "text-signal" : "text-muted"}`}>{reply}</p>
    </div>
  );
}

export function FundingShot() {
  const legend = [
    ["bg-go", "Aid", "$12,000", ""],
    ["bg-ink", "Your budget", "$20,000", ""],
    ["bg-signal", "Still to find", "$27,000", "text-signal"],
  ];
  return (
    <div className="flex flex-col gap-2.5 sm:gap-3.5" role="img" aria-label="Two offers compared by their cost after aid, Northfield the lowest, and your first year at Northfield: aid $12,000, your budget $20,000, $27,000 still to find, with a request for more aid drafted and two scholarships found">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
        <Offer best name="Northfield" tag="Lowest cost" amount="$47,000" reply="Reply by 13 Dec" />
        <Offer name="Kingsbridge" tag="$14,000 more a year" amount="$61,000" reply="Reply by 16 Dec" />
      </div>
      <div className={`rounded-[18px] border border-line bg-surface px-[18px] pb-2 pt-[18px] sm:px-[22px] sm:pt-5 ${LIFT}`}>
        <p className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-serif text-[20px] sm:text-[23px]">Your first year: about $59,000</span>
          <span className="text-[12px] text-muted sm:text-[12.5px]">Northfield, Toronto</span>
        </p>
        <div className="mt-3.5 flex h-3 gap-[3px] overflow-hidden rounded-full sm:mt-4 sm:h-3.5" aria-hidden>
          <span className="w-[20.3%] bg-go" />
          <span className="w-[33.9%] bg-ink" />
          <span className="w-[45.8%] bg-signal" />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-[12px] sm:mt-3.5 sm:text-[13px]">
          {legend.map(([dot, label, value, tone]) => (
            <div key={label}>
              <p className="flex items-center gap-1.5 text-muted">
                <span className={`size-2 rounded-[2px] ${dot}`} /> {label}
              </p>
              <p className={`font-serif text-[18px] sm:text-[21px] ${tone}`}>{value}</p>
            </div>
          ))}
        </div>
        <div className="mt-3.5 border-t border-line">
          {[
            ["More aid from Northfield", "Draft ready", "text-signal", "Read and send", true],
            ["Scholarships for admitted students", "2 found for you", "text-go", "See them", false],
          ].map(([t, s, tone, b, primary], i) => (
            <div key={t as string} className={`flex items-center gap-3 py-3 ${i === 0 ? "border-b border-line" : ""}`}>
              <span className="flex-1">
                <span className="block text-[14px] font-semibold leading-snug sm:text-[14.5px]">{t}</span>
                <span className={`block text-[12px] font-semibold sm:text-[12.5px] ${tone}`}>{s}</span>
              </span>
              <span className={`inline-flex h-9 shrink-0 items-center rounded-[10px] px-3 text-[12.5px] font-semibold sm:px-3.5 sm:text-[13px] ${primary ? "bg-ink text-on-ink" : "border border-line"}`}>{b}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------- 03: the move, dated ----------

function City({ name, code }: { name: string; code: string }) {
  return (
    <span>
      <span className="block font-serif text-[30px] leading-none sm:text-[38px]">{name}</span>
      <span className="mt-2 block font-mono text-[11px] tracking-[0.08em] text-neutral-400 sm:text-[12px]">{code}</span>
    </span>
  );
}

export function MoveShot() {
  const dates = [
    ["Apply for visa", "by 8 Dec"],
    ["Visa decision", "about 26 Feb"],
    ["Land by", "17 Mar"],
    ["First class", "26 Mar"],
  ];
  return (
    <div className="relative pb-14 sm:pb-16">
      <div role="img" aria-label="Your move from Lagos to Toronto: 103 days to go; apply for the visa by 8 Dec, a decision about 26 Feb, land by 17 Mar, first class 26 Mar" className="overflow-hidden rounded-[18px] bg-board text-white shadow-[0_40px_80px_-40px_rgb(9_9_11/0.55)]">
        <div className="flex flex-wrap items-end justify-between gap-4 p-[18px] sm:px-[26px] sm:py-6">
          <div>
            <p className="font-mono text-[10px] tracking-[0.16em] text-neutral-400 sm:text-[10.5px]">YOUR MOVE</p>
            <div className="mt-2.5 flex items-start gap-3 sm:gap-4">
              <City name="Lagos" code="LOS" />
              <svg viewBox="0 0 56 24" className="mt-2 h-[18px] w-[38px] shrink-0 sm:h-[22px] sm:w-[46px]" fill="none" aria-hidden>
                <path d="M2 12h34" stroke="#71717a" strokeWidth="1.5" strokeDasharray="3 4" />
                <path
                  d="M48.5 17.5 47 11l2.9-2.9c1.2-1.2 1.6-2.9 1.2-3.7-.8-.4-2.5 0-3.7 1.2L44.5 8.5 37.7 7c-.4-.1-.7.1-.9.4l-.2.4c-.2.4-.1.8.2 1.1L42 12l-1.7 2.5h-2.5l-.8.8 2.5 1.7 1.7 2.5.8-.8v-2.5l2.5-1.7 2.9 4.4c.2.3.7.4 1.1.2l.4-.2c.3-.2.5-.6.4-1z"
                  fill="#ffffff"
                />
              </svg>
              <City name="Toronto" code="YYZ" />
            </div>
          </div>
          <div className="flex items-end gap-2.5">
            <Flaps digits="103" big />
            <span className="pb-1 text-[12.5px] text-neutral-300 sm:text-[13px]">days to go</span>
          </div>
        </div>
        <div className="relative mx-[18px] border-t border-dashed border-neutral-600 sm:mx-[26px]" aria-hidden>
          <span className="absolute -left-[29px] -top-[11px] size-[22px] rounded-full bg-background sm:-left-[38px] sm:-top-3 sm:size-6" />
          <span className="absolute -right-[29px] -top-[11px] size-[22px] rounded-full bg-background sm:-right-[38px] sm:-top-3 sm:size-6" />
        </div>
        <div className="grid grid-cols-2 gap-x-3.5 gap-y-3 p-[18px] pb-6 text-[13px] sm:grid-cols-4 sm:px-[26px] sm:pb-[22px] sm:pt-[18px]">
          {dates.map(([k, v]) => (
            <div key={k}>
              <p className="text-neutral-400">{k}</p>
              <p className="mt-0.5 font-semibold">{v}</p>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className="absolute bottom-0 left-3 right-3 z-10 flex items-center gap-3.5 rounded-2xl border border-line bg-surface px-4 py-3 shadow-[0_24px_48px_-22px_rgb(9_9_11/0.35)] sm:left-auto sm:right-6 sm:w-[360px]">
        <svg viewBox="0 0 96 28" className="h-[26px] w-16 shrink-0 sm:h-[30px] sm:w-[78px]">
          <polyline points="4,5 48,10 92,22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="92" cy="22" r="3.5" className="fill-go" />
        </svg>
        <span className="leading-tight">
          <span className="block text-[14px] font-semibold sm:text-[14.5px]">Lowest fare today: $768</span>
          <span className="mt-0.5 block text-[12px] text-muted sm:text-[12.5px]">Book it yourself, or get a payment link</span>
        </span>
      </div>
    </div>
  );
}

// ---------- scholarships open to you ----------

// an example profile's matches: real awards from the scholarship library, with what the agents have done
const OPEN: { mono: string; tint: Tint; name: string; meta: string; when: string; status: string; tone: Tint }[] = [
  { mono: "GC", tint: "brand", name: "Gates Cambridge Scholarship", meta: "United Kingdom · Master’s, PhD", when: "Closes 8 Dec or 6 Jan, by course", status: "Essays drafted", tone: "signal" },
  { mono: "EM", tint: "ink", name: "Erasmus Mundus Joint Master’s", meta: "Europe · Master’s", when: "Most close October to February", status: "3 courses fit you", tone: "ink" },
  { mono: "SH", tint: "go", name: "Stipendium Hungaricum", meta: "Hungary · Bachelor’s to PhD", when: "Usually closes mid-January", status: "Fits you", tone: "go" },
  { mono: "MF", tint: "signal", name: "Mastercard Foundation Scholars", meta: "Several countries · Bachelor’s, master’s", when: "Often November to March", status: "Fits you", tone: "go" },
];

export function ScholarshipShot() {
  return (
    <figure className={`m-0 overflow-hidden rounded-[20px] border border-line bg-surface ${LIFT}`} aria-label="An example: scholarships open to a Nigerian applying for a master's in economics">
      <div className="px-[18px] pb-2 pt-[18px] sm:px-[26px] sm:pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <p className="font-serif text-[21px] sm:text-[24px]">Open to you</p>
          <p className="flex flex-wrap gap-1.5">
            {["Nigerian", "Master’s", "Economics"].map((c) => (
              <span key={c} className="rounded-full border border-line px-2.5 py-0.5 text-[12px] text-muted">
                {c}
              </span>
            ))}
          </p>
        </div>
        <ul className="mt-1.5">
          {OPEN.map((s, i) => (
            <li key={s.name} className={`flex gap-3 py-3.5 sm:items-center sm:gap-3.5 ${i < OPEN.length - 1 ? "border-b border-line" : ""}`}>
              <span className={`grid size-9 shrink-0 place-items-center rounded-[10px] text-[12.5px] font-bold tracking-wide sm:size-[42px] sm:text-[13px] ${TINT[s.tint]}`} aria-hidden>
                {s.mono}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold leading-snug sm:text-[15px]">{s.name}</span>
                <span className="block text-[12.5px] text-muted sm:text-[13px]">
                  {s.meta}
                  <span className="hidden sm:inline">
                    {" "}
                    · <span className="font-semibold text-go">Fully funded</span>
                  </span>
                </span>
                <span className="block text-[12.5px] text-muted sm:text-[13px]">
                  <span className="font-semibold text-go sm:hidden">Fully funded · </span>
                  {s.when}
                </span>
                <span className={`mt-2 inline-block rounded-full px-2.5 py-1 text-[12px] font-semibold sm:hidden ${TINT[s.tone]}`}>{s.status}</span>
              </span>
              <span className={`hidden shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold sm:inline ${TINT[s.tone]}`}>{s.status}</span>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="flex gap-2.5 border-t border-line bg-background px-[18px] py-3.5 text-[13px] text-muted sm:px-[26px]">
        <PenLine className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
        The agents draft each scholarship’s essays from your profile. You read and sign before anything is sent.
      </figcaption>
    </figure>
  );
}

// ---------- the iPhone, with Ivyward on WhatsApp ----------

function Bubble({ children, time, full }: { children: ReactNode; time: string; full?: boolean }) {
  return (
    <div className={`self-start rounded-[2px_10px_10px_10px] bg-white px-[9px] pb-[5px] pt-1.5 shadow-[0_1px_0.5px_rgb(11_20_26/0.13)] ${full ? "w-[86%]" : "max-w-[86%]"}`}>
      {children}
      <span className="mt-px block text-right text-[10px] text-[#667781]">{time}</span>
    </div>
  );
}

function Day({ children }: { children: ReactNode }) {
  return <span className="my-[3px] self-center rounded-[7px] bg-white px-[9px] py-[3px] text-[11px] font-medium text-[#54656f] shadow-[0_1px_0.5px_rgb(11_20_26/0.13)]">{children}</span>;
}

function WaButton({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex h-[34px] items-center justify-center gap-1.5 rounded-[9px] bg-white text-[13px] font-medium text-[#027eb5] shadow-[0_1px_0.5px_rgb(11_20_26/0.13)]">
      {icon}
      {children}
    </span>
  );
}

// an iPhone in the current Pro shape: titanium frame, side buttons, Dynamic Island, home indicator. 320 wide by
// default; the chat inside is drawn for that size and scaled with the frame on smaller screens
export function IPhoneChat({ className = "" }: { className?: string }) {
  const side = "absolute w-[3.5px] bg-gradient-to-r from-[#1c1c1f] to-[#46464c]";
  return (
    <div
      role="img"
      aria-label="Ivyward on WhatsApp on an iPhone: the agents tell Ada that Kingsbridge University admitted her, found in the decision email, with Confirm and See the offer buttons; she taps Confirm; the next morning, a note that a sponsor replied to her request for support"
      className={`relative h-[659px] w-[320px] shrink-0 ${className}`}
    >
      <span className={`${side} -left-[2.5px] top-[112px] h-[30px] rounded-l-[2px]`} />
      <span className={`${side} -left-[2.5px] top-[161px] h-[46px] rounded-l-[2px]`} />
      <span className={`${side} -left-[2.5px] top-[217px] h-[46px] rounded-l-[2px]`} />
      <span className={`${side} -right-[2.5px] top-[178px] h-[72px] rounded-r-[2px]`} />
      <div className="absolute inset-0 rounded-[54px] bg-[linear-gradient(140deg,#5b5b61_0%,#2c2c30_16%,#1c1c1f_50%,#303034_84%,#55555b_100%)] p-1 shadow-[0_60px_100px_-40px_rgb(0_0_0/0.85),0_0_0_1px_rgb(255_255_255/0.07)]">
        <div className="h-full rounded-[50px] bg-[#050505] p-[10px]">
          <div className="relative flex h-full flex-col overflow-hidden rounded-[40px] bg-[#efeae2] text-left font-sans text-[#111b21]">
            <div className="relative flex h-[47px] shrink-0 items-center justify-between bg-[#f6f6f6] pl-8 pr-6 pt-1 text-[14.5px] font-semibold text-neutral-950">
              <span>9:41</span>
              <span className="absolute left-1/2 top-2.5 h-[27px] w-[93px] -translate-x-1/2 rounded-full bg-black" />
              <span className="flex items-center gap-[5px]">
                <svg viewBox="0 0 17 11" className="h-[11px] w-[17px]" fill="currentColor" aria-hidden>
                  <rect x="0" y="7" width="3" height="4" rx="1" />
                  <rect x="4.6" y="5" width="3" height="6" rx="1" />
                  <rect x="9.2" y="2.5" width="3" height="8.5" rx="1" />
                  <rect x="13.8" y="0" width="3" height="11" rx="1" />
                </svg>
                <svg viewBox="0 0 16 12" className="h-[11px] w-[15px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <path d="M1.5 4.3a9.5 9.5 0 0 1 13 0" />
                  <path d="M4.3 7.1a5.6 5.6 0 0 1 7.4 0" />
                  <circle cx="8" cy="10.1" r="1.2" fill="currentColor" stroke="none" />
                </svg>
                <svg viewBox="0 0 25 12" className="h-3 w-[25px]" aria-hidden>
                  <rect x="0.5" y="0.5" width="21" height="11" rx="3.2" fill="none" stroke="currentColor" strokeOpacity="0.4" />
                  <rect x="2" y="2" width="16.5" height="8" rx="1.8" fill="currentColor" />
                  <path d="M23 4v4c.8-.3 1.4-1.1 1.4-2S23.8 4.3 23 4Z" fill="currentColor" fillOpacity="0.45" />
                </svg>
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-[7px] border-b border-[#e3e3e3] bg-[#f6f6f6] pb-2 pl-1.5 pr-3.5 pt-1">
              <ChevronLeft className="size-6 text-neutral-950" strokeWidth={2.2} aria-hidden />
              <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-[#9b2c4e] text-white">
                <Mark className="size-[19px] text-white" />
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[14.5px] font-semibold text-neutral-950">Ivyward</span>
                <span className="block text-[11px] text-[#667781]">Business account</span>
              </span>
              <span className="flex items-center gap-[18px] text-neutral-950">
                <Video className="size-[21px]" strokeWidth={1.9} aria-hidden />
                <Phone className="size-[18px]" strokeWidth={1.9} aria-hidden />
              </span>
            </div>
            <div className="flex min-h-0 flex-1 flex-col justify-end gap-[5px] overflow-hidden p-2.5 text-[13px] leading-[1.38]">
              <Day>Yesterday</Day>
              <Bubble time="18:02" full>
                Hi Ada, good news from Kingsbridge University: you’re admitted. Your agents read the decision email and added the offer. Tap Confirm, and they’ll compare it with Northfield’s and start on funding.
              </Bubble>
              <div className="-mt-[3px] flex w-[86%] flex-col gap-0.5 self-start">
                <WaButton icon={<Reply className="size-[15px]" aria-hidden />}>Confirm</WaButton>
                <WaButton icon={<ArrowUpRight className="size-[15px]" aria-hidden />}>See the offer</WaButton>
              </div>
              <div className="flex max-w-[80%] items-end gap-2 self-end rounded-[10px_2px_10px_10px] bg-[#d9fdd3] pb-[5px] pl-2.5 pr-2 pt-1.5 shadow-[0_1px_0.5px_rgb(11_20_26/0.13)]">
                Confirm
                <span className="inline-flex shrink-0 items-center gap-[3px] text-[10px] text-[#667781]">
                  18:05
                  <svg viewBox="0 0 16 11" className="h-[11px] w-4" fill="none" stroke="#53bdeb" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="m1 6 3 3 6-7.5" />
                    <path d="m7.5 8.6.9.9 6-7.5" />
                  </svg>
                </span>
              </div>
              <Day>Today</Day>
              <Bubble time="08:41">Hi Ada, Tunde Adeyemi replied to your request for support with your studies. Read the reply in your Messages on Ivyward.</Bubble>
            </div>
            <div className="flex shrink-0 items-center gap-[11px] border-t border-[#e3e3e3] bg-[#f6f6f6] px-3 pb-[26px] pt-2 text-neutral-950">
              <Plus className="size-[23px]" strokeWidth={1.9} aria-hidden />
              <span className="h-8 flex-1 rounded-full border border-[#e3e3e3] bg-white" />
              <Camera className="size-[21px]" strokeWidth={1.8} aria-hidden />
              <Mic className="size-[21px]" strokeWidth={1.8} aria-hidden />
            </div>
            <span className="absolute bottom-2 left-1/2 h-[5px] w-[105px] -translate-x-1/2 rounded-full bg-neutral-950" />
          </div>
        </div>
      </div>
    </div>
  );
}

