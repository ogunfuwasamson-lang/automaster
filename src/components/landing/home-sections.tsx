import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  Award,
  Bell,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Gift,
  Landmark,
  ListChecks,
  Mail,
  MapPin,
  MessageCircle,
  Pause,
  PenLine,
  Plane,
  Plus,
  Puzzle,
  Receipt,
  Scale,
  Send,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { CampusInk } from "@/components/landing/campus-ink";
import { ApplicationShot, Chip, DashboardShot, FundingShot, IPhoneChat, MoveShot, ScholarshipShot } from "@/components/landing/home-mocks";
import { HeroSearch } from "@/components/landing/home-search";
import { whatsappStartUrl } from "@/components/landing/whatsapp-start";
import { CREDIT_ROWS, type HomePrices } from "@/lib/home-page";
import { CREDITS } from "@/lib/credit-prices";
import { CHANNELS, SITE } from "@/lib/site";

// the homepage, section by section (app/page.tsx puts them in order). premium and editorial: big serif type,
// generous space, the campus drawing, one product picture per section.

const SIGNUP = "/login?mode=signup";

export function pill(kind: "ink" | "outline", size: "md" | "lg" = "md") {
  const box = size === "lg" ? "min-h-[54px] px-[30px] text-[16px]" : "min-h-[50px] px-6 text-[15.5px]";
  const look = kind === "ink" ? "bg-ink text-on-ink hover:opacity-90" : "border border-line bg-surface text-foreground hover:border-neutral-400 dark:hover:border-neutral-500";
  return `inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-[opacity,border-color] ${box} ${look}`;
}

const H2 = "font-display text-[40px] leading-[1.05] lg:text-[52px] lg:leading-[1.04]";

function Kicker({ tone, children }: { tone: string; children: ReactNode }) {
  return <p className={`text-[11.5px] font-semibold uppercase tracking-[0.16em] lg:text-[12px] ${tone}`}>{children}</p>;
}

// ---------- hero ----------

export function Hero({ countries, defaultCountry, invite }: { countries: string[]; defaultCountry: string; invite: string | null }) {
  return (
    <section className="relative" aria-labelledby="hero">
      <CampusInk id="hero-ink" className="absolute inset-x-0 -top-10 hidden h-[760px] w-full sm:block" />
      <CampusInk id="hero-ink-m" align="xMaxYMax" className="absolute inset-x-0 top-[330px] h-[440px] w-full sm:hidden" />
      <div className="rise relative mx-auto max-w-[1100px] px-5 pt-4 sm:px-8 sm:pt-[52px] sm:text-center">
        <a href="#move" className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/85 py-1 pl-1 pr-3 text-[13px] text-muted transition-colors hover:text-foreground sm:pr-3.5 sm:text-[14px]">
          <span className="rounded-full bg-brand px-2.5 py-0.5 text-[11.5px] font-bold text-white dark:text-neutral-950 sm:text-[12px]">New</span>
          Your move, planned the day you say yes <ArrowRight className="size-3.5" aria-hidden />
        </a>
        <h1 id="hero" className="font-display mt-[22px] text-[43px] leading-[1.04] sm:mx-auto sm:mt-[30px] sm:max-w-[1020px] sm:text-[clamp(52px,6.2vw,88px)] sm:leading-none">
          From your first application to your first day in school.
        </h1>
        <p className="mt-[18px] text-[16.5px] leading-relaxed text-muted sm:mx-auto sm:mt-7 sm:max-w-[620px] sm:text-[clamp(16.5px,1.5vw,20px)]">
          Ivyward’s AI agents find programmes and scholarships that fit you, write and submit your applications, and ask for fee waivers and aid. Then they plan your visa, flights and first weeks. You approve every step.
        </p>
        <HeroSearch countries={countries} defaultCountry={defaultCountry} />
        <ul className="mt-5 flex flex-col gap-2 text-[14.5px] text-muted sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-[26px] sm:text-[14px]">
          <li className="flex items-center gap-2">
            <Check className="size-4 text-go" strokeWidth={2.4} aria-hidden /> Free to start, with {CREDITS.welcome} credits
          </li>
          <li className="flex items-center gap-2">
            <Check className="size-4 text-go" strokeWidth={2.4} aria-hidden /> No application goes to a school until you sign it
          </li>
          <li>
            <a href={whatsappStartUrl(invite)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold text-foreground underline decoration-line underline-offset-4 hover:decoration-foreground sm:min-h-0">
              <MessageCircle className="size-4" aria-hidden /> Or start on WhatsApp
            </a>
          </li>
        </ul>
      </div>
      <div className="mx-auto mt-10 max-w-[1136px] px-3.5 pb-16 sm:mt-[60px] sm:px-8 sm:pb-[72px]">
        {/* the labels hang off the picture's corners, over its padding only */}
        <div className="relative">
          <Chip className="-right-3 -top-7 sm:hidden" tint="go" icon={<Check className="size-4" strokeWidth={2.4} aria-hidden />} title="Fee waived" sub="Kingsbridge, 2 Dec" />
          <Chip className="-right-8 -top-[30px] hidden sm:flex" tint="signal" icon={<Plane className="size-[18px]" aria-hidden />} title="Fare dropped to $768" sub="Lagos to Toronto, today" />
          <Chip className="-bottom-[30px] -left-8 hidden sm:flex" tint="go" icon={<Check className="size-4" strokeWidth={2.4} aria-hidden />} title="Fee waived" sub="Kingsbridge, 2 Dec" />
          <DashboardShot />
        </div>
      </div>
    </section>
  );
}

// ---------- the facts, in brief ----------

const FACTS: [string, string][] = [
  ["Degrees", "Bachelor’s, master’s, MBA and PhD, in any country"],
  ["Funding", "Fee waivers, scholarships and aid, asked for"],
  ["Built for", "Africa, South Asia, the Middle East and beyond"],
  ["Once you’re in", "Visa, flights and first weeks, planned free"],
];
const FACT_EDGES = [
  "border-b border-r lg:border-0 lg:pl-0",
  "border-b lg:border-b-0 lg:border-l",
  "border-r lg:border-r-0 lg:border-l",
  "lg:border-l lg:pr-0",
];

export function Facts() {
  return (
    <section aria-label="Ivyward in brief" className="border-y border-line bg-surface">
      <dl className="mx-auto grid max-w-6xl grid-cols-2 lg:grid-cols-4 lg:px-5">
        {FACTS.map(([t, d], i) => (
          <div key={t} className={`border-line px-5 py-[22px] lg:px-7 lg:py-8 ${FACT_EDGES[i]}`}>
            <dt className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-brand lg:text-[11.5px]">{t}</dt>
            <dd className="mt-1.5 font-display text-[17px] leading-snug lg:mt-2 lg:text-[21px]">{d}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

// ---------- how it works: three chapters ----------

type Tone = "brand" | "go" | "ink";
const TONE: Record<Tone, { text: string; tile: string }> = {
  brand: { text: "text-brand", tile: "bg-brand/10 text-brand" },
  go: { text: "text-go", tile: "bg-go/10 text-go" },
  ink: { text: "text-foreground", tile: "bg-neutral-100 text-foreground dark:bg-neutral-800" },
};

function Chapter(p: { id: string; n: string; label: string; tone: Tone; title: string; body: string; items: [LucideIcon, string][]; visual: ReactNode; flip?: boolean; last?: boolean }) {
  const t = TONE[p.tone];
  return (
    <article id={p.id} aria-labelledby={`${p.id}-h`} className={`mt-14 grid scroll-mt-20 items-center gap-8 border-t border-line pt-9 lg:gap-[72px] lg:pt-[52px] ${p.flip ? "lg:grid-cols-[7fr_5fr]" : "lg:grid-cols-[5fr_7fr]"} ${p.last ? "" : "lg:pb-[52px]"} ${p.id === "in" ? "lg:mt-14" : "lg:mt-0"}`}>
      <div className={p.flip ? "lg:order-2" : ""}>
        <p className={`flex items-center gap-2.5 text-[11.5px] font-semibold uppercase tracking-[0.16em] lg:text-[12px] ${t.text}`}>
          <span className="font-display text-[18px] tracking-normal lg:text-[20px]">{p.n}</span>
          {p.label}
        </p>
        <h3 id={`${p.id}-h`} className="font-display mt-3.5 text-balance text-[33px] leading-[1.06] lg:mt-4 lg:text-[46px] lg:leading-[1.05]">
          {p.title}
        </h3>
        <p className="mt-3.5 text-[16px] leading-relaxed text-muted lg:mt-[18px] lg:text-[17px]">{p.body}</p>
        <ul className="mt-6 flex flex-col gap-3 text-[15.5px] lg:mt-7 lg:gap-3.5 lg:text-[16px]">
          {p.items.map(([Icon, text]) => (
            <li key={text} className="flex items-center gap-3.5">
              <span className={`grid size-9 shrink-0 place-items-center rounded-[10px] lg:size-[38px] lg:rounded-[11px] ${t.tile}`} aria-hidden>
                <Icon className="size-[18px]" />
              </span>
              {text}
            </li>
          ))}
        </ul>
      </div>
      <div className={p.flip ? "lg:order-1" : ""}>{p.visual}</div>
    </article>
  );
}

export function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-h" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-6 pt-[88px] lg:pb-0 lg:pt-28">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <h2 id="how-h" className="font-display text-[41px] leading-[1.04] lg:text-[56px] lg:leading-[1.02]">
          Every step,
          <br />
          <span className="text-brand">up to your first day.</span>
        </h2>
        <p className="max-w-[360px] text-[16.5px] leading-relaxed text-muted lg:mb-2 lg:text-[17px]">
          One team of agents works the whole road: your applications, your funding, then your move. You approve anything that speaks for you.
        </p>
      </div>
      <Chapter
        id="in"
        n="01"
        label="Get in"
        tone="brand"
        title="Applications, done properly."
        body="Agents check each programme against its official pages, draft your essays from facts you gave them, then fill in every form and upload your documents."
        items={[
          [ListChecks, "A shortlist checked against official pages"],
          [PenLine, "Essays from your own facts, fact-checked"],
          [Send, "Forms filled and sent; fee waivers asked first"],
        ]}
        visual={<ApplicationShot />}
      />
      <Chapter
        id="funded"
        n="02"
        label="Get funded"
        tone="go"
        flip
        title="Funding, chased at every step."
        body="Fee waivers before you pay a fee. Scholarships that fit you while you apply. After an admission, more aid from your school and beyond it, with every offer compared by what it really costs. You approve every request."
        items={[
          [Receipt, "Fee waivers asked for before you pay"],
          [Award, "Scholarships found and applied for"],
          [Scale, "Offers compared by their cost after aid"],
          [Mail, "More aid asked for, even from your employer"],
        ]}
        visual={<FundingShot />}
      />
      <Chapter
        id="move"
        n="03"
        label="Get there"
        tone="ink"
        last
        title="Your move, planned to the day."
        body="Accept an offer and the agents plan what follows, worked back from your first class: a visa that lands before you fly, fares watched every morning, first nights near campus, and a guide to your new city."
        items={[
          [Landmark, "A visa timed to your flight"],
          [Plane, "Fares watched daily; book your way"],
          [MapPin, "A city guide, and what’s on each week"],
        ]}
        visual={<MoveShot />}
      />
    </section>
  );
}

// ---------- scholarships ----------

const SCHOLARSHIP_TOOLS: { icon: LucideIcon; title: string; body: string; href: string; external?: boolean }[] = [
  { icon: Calendar, title: "Scholarship deadlines", body: "When each big award usually closes, month by month.", href: "/scholarships/deadlines" },
  { icon: Bell, title: "Deadline alerts", body: "A monthly email of the awards closing in the next few weeks.", href: "/alerts" },
  { icon: MessageCircle, title: "5 scholarships a day", body: "Follow Global Scholarship by Ivyward AI on WhatsApp.", href: CHANNELS.whatsapp, external: true },
  { icon: Receipt, title: "Application fee waivers", body: "Who qualifies, and the email that works. A free guide.", href: "/guides/how-to-get-application-fee-waivers" },
];

function ToolLink({ t, children, className }: { t: (typeof SCHOLARSHIP_TOOLS)[number]; children: ReactNode; className: string }) {
  return t.external ? (
    <a href={t.href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  ) : (
    <Link href={t.href} className={className}>
      {children}
    </Link>
  );
}

export function Scholarships() {
  return (
    <section id="scholarships" aria-labelledby="sch-h" className="mt-24 scroll-mt-20 border-y border-line bg-surface lg:mt-28">
      <div className="mx-auto max-w-6xl px-5 pb-[72px] pt-20 lg:pb-24 lg:pt-[104px]">
        <div className="grid items-center gap-9 lg:grid-cols-[5fr_6fr] lg:gap-16">
          <div>
            <Kicker tone="text-go">Scholarships</Kicker>
            <h2 id="sch-h" className={`${H2} mt-3.5 text-[38px] lg:mt-4`}>
              Scholarships that fit you, before they close.
            </h2>
            <p className="mt-4 text-[16px] leading-relaxed text-muted lg:mt-[18px] lg:text-[17px]">
              See which fully funded awards are open to you, from Chevening to Erasmus Mundus, and when each closes. Then your agents apply for them.
            </p>
            <div className="mt-[26px] flex flex-col gap-2.5 sm:flex-row sm:flex-wrap lg:mt-[30px] lg:gap-3">
              <Link href="/tools/scholarship-finder" className={pill("ink")}>
                Find your scholarships <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link href="/scholarships" className={pill("outline")}>
                Browse all scholarships
              </Link>
            </div>
          </div>
          <div className="-mx-1.5 sm:mx-0">
            <ScholarshipShot />
          </div>
        </div>
        <ul className="mt-8 border-t border-line sm:hidden">
          {SCHOLARSHIP_TOOLS.map((t) => (
            <li key={t.title} className="border-b border-line last:border-b-0">
              <ToolLink t={t} className="flex items-center gap-3.5 py-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-go/10 text-go" aria-hidden>
                  <t.icon className="size-[19px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15.5px] font-semibold">{t.title}</span>
                  <span className="block text-[13.5px] text-muted">{t.body}</span>
                </span>
                <ChevronRight className="size-[18px] shrink-0 text-muted" aria-hidden />
              </ToolLink>
            </li>
          ))}
        </ul>
        <ul className="mt-14 hidden gap-3.5 sm:grid sm:grid-cols-2 lg:grid-cols-4">
          {SCHOLARSHIP_TOOLS.map((t) => (
            <li key={t.title}>
              <ToolLink t={t} className="group flex h-full flex-col gap-1 rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-neutral-400 dark:hover:border-neutral-500">
                <span className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-[11px] bg-go/10 text-go" aria-hidden>
                    <t.icon className="size-[19px]" />
                  </span>
                  <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
                <span className="mt-2.5 text-[16px] font-semibold">{t.title}</span>
                <span className="text-[14px] leading-relaxed text-muted">{t.body}</span>
              </ToolLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------- always on: the agents reach you ----------

const CHANNEL_TILES: [LucideIcon, string, string][] = [
  [Mail, "Gmail", "Reads what your schools send"],
  [Calendar, "Google Calendar", "Every deadline, with reminders"],
  [MessageCircle, "WhatsApp", "Nudges you answer with a tap"],
  [Puzzle, "Chrome extension", "Forms that need your browser"],
];

export function AlwaysOn() {
  return (
    <section aria-labelledby="on-h" className="overflow-hidden bg-[#111113] text-neutral-50 dark:border-y dark:border-line dark:bg-surface">
      <div className="mx-auto grid max-w-6xl gap-11 px-5 pb-[72px] pt-20 lg:grid-cols-[6fr_5fr] lg:gap-x-20 lg:gap-y-10 lg:py-24">
        <div className="lg:col-start-1 lg:row-start-1 lg:self-end">
          <Kicker tone="text-[#f0a3bd]">Always on</Kicker>
          <h2 id="on-h" className="font-display mt-3.5 text-[40px] leading-[1.05] lg:mt-4 lg:text-[58px] lg:leading-[1.04]">
            Agents that don’t wait to be asked.
          </h2>
          <p className="mt-4 max-w-[520px] text-[16.5px] leading-relaxed text-neutral-300 lg:mt-5 lg:text-[18px]">
            Every morning they read your school replies and watch your deadlines, scholarships, offers and fares. What changed reaches you on WhatsApp or by email, with a tap to answer.
          </p>
        </div>
        <div className="flex justify-center max-[359px]:[zoom:0.86] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:items-center">
          <IPhoneChat />
        </div>
        <ul className="grid grid-cols-2 gap-2.5 lg:col-start-1 lg:row-start-2 lg:gap-3 lg:self-start">
          {CHANNEL_TILES.map(([Icon, name, body]) => (
            <li key={name} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 lg:flex lg:gap-3.5">
              <span className="grid size-[38px] shrink-0 place-items-center rounded-[10px] bg-white/10 lg:size-10" aria-hidden>
                <Icon className="size-[18px] text-neutral-50" strokeWidth={1.8} />
              </span>
              <span className="block">
                <span className="mt-3 block text-[15px] font-semibold lg:mt-0 lg:text-[16px]">{name}</span>
                <span className="mt-0.5 block text-[13px] leading-snug text-neutral-400 lg:text-[14px]">{body}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------- the same season, three ways ----------

const COMPARE: [string, string, string, string][] = [
  ["Programmes", "Hours on rankings and pages", "A list from experience", "Each checked against its official pages"],
  ["Essays", "From scratch, every school", "Edited over several calls", "Drafted from your facts, fact-checked"],
  ["Forms", "Every page, by you", "Usually still you", "Filled in, documents uploaded"],
  ["Funding", "Up to you to ask", "Advice on where to ask", "Waivers, aid and scholarships asked for"],
  ["After the offer", "Visa and travel on your own", "Often ends at the offer", "Visa, flights and first weeks planned"],
  ["Cost", "Your time", "Per school, or a package", "Free to start, then credits"],
];

function MiniMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden>
      <path d="M5 28V11l3-4 3 4v17M21 28V11l3-4 3 4v17" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M11 28V19a5 5 0 0 1 10 0v9" stroke="currentColor" strokeWidth="2.6" />
      <path d="M3 28h26" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Compare() {
  const cell = "border-t border-line px-3.5 py-3.5 align-top";
  return (
    <section id="compare" aria-labelledby="compare-h" className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-[88px] lg:pt-28">
      <div className="grid gap-7 lg:grid-cols-[4fr_8fr] lg:gap-16">
        <div>
          <h2 id="compare-h" className={`${H2} text-[36px] lg:text-[46px]`}>
            On your own, with a consultant, or with Ivyward.
          </h2>
          <p className="mt-3.5 text-[16px] leading-relaxed text-muted lg:mt-[18px]">The same season, three ways. In every one of them, you sign your own applications.</p>
          <p className="mt-[18px] hidden text-[13px] text-muted lg:block">Consultants differ, and some do much more. This is the usual arrangement, not any one firm.</p>
        </div>
        <table className="hidden w-full border-separate border-spacing-0 text-[14.5px] lg:table">
          <thead>
            <tr>
              <td className="pb-4" />
              <th scope="col" className="px-3.5 pb-4 text-left font-semibold text-muted">
                On your own
              </th>
              <th scope="col" className="px-3.5 pb-4 text-left font-semibold text-muted">
                A consultant
              </th>
              <th scope="col" className="rounded-t-2xl bg-ink px-[18px] pb-4 pt-[18px] text-left font-semibold text-on-ink">
                <span className="flex items-center gap-2">
                  <MiniMark className="size-[18px] text-[#f0a3bd] dark:text-[#9b2c4e]" /> Ivyward
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {COMPARE.map(([label, own, consultant, ivy], i) => (
              <tr key={label}>
                <th scope="row" className={`${cell} text-left font-semibold`}>
                  {label}
                </th>
                <td className={`${cell} text-muted`}>{own}</td>
                <td className={`${cell} text-muted`}>{consultant}</td>
                <td className={`border-t border-on-ink/10 bg-ink px-[18px] py-3.5 align-top text-on-ink ${i === COMPARE.length - 1 ? "rounded-b-2xl pb-5" : ""}`}>{ivy}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="flex flex-col gap-3 lg:hidden">
          {COMPARE.map(([label, own, consultant, ivy]) => (
            <li key={label} className="overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="bg-ink px-4 pb-4 pt-3.5 text-on-ink">
                <p className="flex items-center justify-between gap-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#f0a3bd] dark:text-[#9b2c4e]">{label}</span>
                  <span className="flex items-center gap-1.5 text-[12px] text-on-ink/60">
                    <MiniMark className="size-[13px]" /> Ivyward
                  </span>
                </p>
                <p className="mt-1.5 text-[16px] font-semibold leading-snug">{ivy}</p>
              </div>
              <dl className="grid grid-cols-2 text-[13px] leading-snug">
                <div className="border-r border-line px-4 pb-3.5 pt-3">
                  <dt className="text-[11.5px] text-muted">On your own</dt>
                  <dd className="mt-1">{own}</dd>
                </div>
                <div className="px-4 pb-3.5 pt-3">
                  <dt className="text-[11.5px] text-muted">A consultant</dt>
                  <dd className="mt-1">{consultant}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
        <p className="text-[13px] text-muted lg:hidden">Consultants differ, and some do much more. This is the usual arrangement, not any one firm.</p>
      </div>
    </section>
  );
}

// ---------- you stay in charge ----------

const CONTROL: [LucideIcon, string, string][] = [
  [PenLine, "You sign every application", "No application goes to a school until you’ve read it and signed it."],
  [Check, "Every fact is yours", "Agents use only what’s in your profile. When documents disagree, you pick."],
  [Undo2, "Emails you can take back", "Outgoing emails wait a few minutes, so you can undo them."],
  [Landmark, "Government forms stay yours", "Your visa answers are prepared; you fill in and submit the form."],
  [CreditCard, "Your card never reaches us", "Schools and travel providers are paid on their own pages."],
  [Pause, "One stop button", "Pause every agent at once. Your data isn’t used to train AI models."],
];

export function Control() {
  return (
    <section aria-labelledby="control-h" className="mx-auto max-w-6xl px-5 pt-[88px] lg:pt-28">
      <h2 id="control-h" className={H2}>
        You stay in charge.
      </h2>
      <p className="mt-3.5 max-w-[520px] text-[16.5px] leading-relaxed text-muted lg:text-[17px]">Agents do the legwork. Anything that speaks for you, or spends your money, waits for your yes.</p>
      <ul className="mt-7 grid border-t border-line sm:grid-cols-2 lg:mt-10 lg:grid-cols-3 lg:border-l">
        {CONTROL.map(([Icon, title, body]) => (
          <li key={title} className="flex gap-4 border-b border-line py-[18px] sm:pr-6 lg:block lg:border-r lg:px-7 lg:pb-7 lg:pt-[26px]">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand lg:size-auto lg:place-items-start lg:bg-transparent" aria-hidden>
              <Icon className="size-[19px] lg:size-6" strokeWidth={1.9} />
            </span>
            <span>
              <span className="block text-[16px] font-semibold lg:mt-4 lg:text-[17px]">{title}</span>
              <span className="mt-0.5 block text-[14.5px] leading-relaxed text-muted lg:mt-1.5 lg:text-[15px]">{body}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- pricing: free, and one paid plan for where the visitor is ----------

export function Pricing({ prices }: { prices: HomePrices }) {
  const { paid } = prices;
  return (
    <section id="pricing" aria-labelledby="price-h" className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-[88px] lg:pt-28">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-3.5">
        <h2 id="price-h" className={H2}>
          Start free.
          <br />
          <span className="text-brand">Pay as you apply.</span>
        </h2>
        <p className="max-w-[400px] text-[16px] leading-relaxed text-muted lg:mb-1.5">One paid plan when you need more, priced for where you are. Planning your move after an admission costs nothing.</p>
      </div>
      <div className="mt-7 grid gap-3 lg:mt-10 lg:grid-cols-3 lg:gap-[18px]">
        <div className="flex flex-col rounded-[20px] border border-line bg-surface p-6 lg:p-7">
          <h3 className="font-sans text-[16px] font-semibold">Free</h3>
          <p className="mt-[18px] flex items-baseline gap-2">
            <span className="font-display text-[52px] leading-none">{prices.free}</span>
            <span className="text-[15px] text-muted">to start</span>
          </p>
          <ul className="mb-[18px] mt-6 flex flex-col gap-2.5 text-[15px]">
            {["25 credits to start: enough for your first application", "A shortlist of checked programmes", "Deadlines, fees and funding for each"].map((t) => (
              <li key={t} className="flex gap-2.5">
                <Check className="mt-0.5 size-[18px] shrink-0 text-go" strokeWidth={2.4} aria-hidden /> {t}
              </li>
            ))}
          </ul>
          <p className="mb-6 text-[13.5px] text-muted">Invite a friend and you both get {CREDITS.invite} credits, enough for one application.</p>
          <Link href={SIGNUP} className={`${pill("outline")} mt-auto`}>
            Start free
          </Link>
        </div>
        <div className="flex flex-col rounded-[20px] bg-ink p-6 text-on-ink lg:p-7">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-sans text-[16px] font-semibold">{paid.title}</h3>
            {prices.where && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-on-ink/10 py-1 pl-2 pr-[11px] text-[12.5px] text-on-ink/85">
                <MapPin className="size-[13px] text-[#f0a3bd] dark:text-[#9b2c4e]" strokeWidth={2.2} aria-hidden /> {prices.where}
              </span>
            )}
          </div>
          <p className="mt-[18px] flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="font-display text-[52px] leading-none">{paid.price}</span>
            <span className="text-[15px] text-on-ink/65">{paid.per}</span>
          </p>
          <ul className="mb-[18px] mt-6 flex flex-col gap-2.5 text-[15px] text-on-ink/90">
            {paid.items.map((t) => (
              <li key={t} className="flex gap-2.5">
                <Check className="mt-0.5 size-[18px] shrink-0 text-[#34d399] dark:text-[#047857]" strokeWidth={2.4} aria-hidden /> {t}
              </li>
            ))}
          </ul>
          <p className="mb-6 text-[13.5px] text-on-ink/65">
            An application uses {CREDITS.application} credits; checking a programme or scholarship, {CREDITS.check}. {paid.note}
          </p>
          <Link href={SIGNUP} className="mt-auto inline-flex min-h-[50px] items-center justify-center rounded-full bg-on-ink text-[15.5px] font-semibold text-ink transition-opacity hover:opacity-90">
            {paid.cta}
          </Link>
        </div>
        <div className="flex flex-col rounded-[20px] bg-neutral-100 p-6 lg:p-7 dark:bg-neutral-900">
          <h3 className="font-sans text-[16px] font-semibold">What credits pay for</h3>
          <dl className="mt-2.5">
            {CREDIT_ROWS.map(([what, cost]) => (
              <div key={what} className="flex items-baseline justify-between gap-4 border-b border-line py-3">
                <dt className="text-[14.5px] text-muted">{what}</dt>
                <dd className={`shrink-0 font-display text-[20px] ${cost === "Free" ? "text-go" : ""}`}>{cost}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-auto flex gap-2.5 pt-[18px] text-[13.5px] text-muted">
            <Gift className="mt-0.5 size-[18px] shrink-0 text-brand" strokeWidth={1.9} aria-hidden />
            Invite a friend: when they finish setup, you both get {CREDITS.invite} credits.
          </p>
        </div>
      </div>
      <p className="mt-4 flex gap-2 text-[13.5px] text-muted lg:mt-[18px]">
        <MapPin className="mt-0.5 size-[15px] shrink-0" aria-hidden />
        <span>
          {prices.where ? `Prices shown for ${prices.where}. ` : ""}Application fees are paid to schools directly, and the agents ask for fee waivers first.{" "}
          <Link href="/pricing" className="font-medium text-foreground underline decoration-line underline-offset-4 hover:decoration-foreground">
            Full pricing
          </Link>
        </span>
      </p>
    </section>
  );
}

// ---------- questions ----------

function Question({ q, a, open }: { q: string; a: string; open?: boolean }) {
  return (
    <details className="group border-b border-line" open={open}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-5 py-4 lg:gap-6 lg:py-[19px] [&::-webkit-details-marker]:hidden">
        <h3 className="font-sans text-[16.5px] font-medium leading-snug lg:text-[18px]">{q}</h3>
        <Plus className="size-5 shrink-0 text-muted transition-transform group-open:rotate-45" strokeWidth={1.8} aria-hidden />
      </summary>
      <p className="-mt-1 pb-5 pr-8 text-[15px] leading-relaxed text-muted lg:pr-12 lg:text-[16px]">{a}</p>
    </details>
  );
}

export function Questions({ featured, more }: { featured: [string, string][]; more: [string, string][] }) {
  return (
    <section id="faq" aria-labelledby="faq-h" className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-[88px] lg:pt-28">
      <div className="grid gap-6 lg:grid-cols-[4fr_8fr] lg:gap-16">
        <div>
          <h2 id="faq-h" className={H2}>
            Questions people ask.
          </h2>
          <p className="mt-3 text-[15.5px] leading-relaxed text-muted lg:mt-[18px] lg:text-[16px]">
            More in our{" "}
            <Link href="/guides" className="font-semibold text-brand underline decoration-current/30 underline-offset-4">
              free guides
            </Link>{" "}
            on fee waivers, scholarships and statements of purpose.
          </p>
        </div>
        <div className="border-t border-line">
          {featured.map(([q, a], i) => (
            <Question key={q} q={q} a={a} open={i === 0} />
          ))}
          {more.length > 0 && (
            <details className="group/more">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 py-4 text-[15px] font-semibold text-brand [&::-webkit-details-marker]:hidden">
                More questions ({more.length}) <ChevronDown className="size-4 transition-transform group-open/more:rotate-180" aria-hidden />
              </summary>
              <div className="border-t border-line">
                {more.map(([q, a]) => (
                  <Question key={q} q={q} a={a} />
                ))}
              </div>
            </details>
          )}
        </div>
      </div>
    </section>
  );
}

// ---------- the close ----------

export function Closing({ invite }: { invite: string | null }) {
  return (
    <section id="start" aria-labelledby="cta-h" className="relative mt-24 overflow-hidden border-t border-line lg:mt-28">
      <CampusInk id="close-ink" className="absolute inset-x-0 bottom-0 hidden h-[480px] w-full opacity-75 sm:block" />
      <CampusInk id="close-ink-m" align="xMinYMax" className="absolute inset-x-0 bottom-0 h-[340px] w-full opacity-90 sm:hidden" />
      <div className="relative mx-auto max-w-[900px] px-5 pb-[220px] pt-[76px] text-center sm:pb-[164px] sm:pt-28">
        <h2 id="cta-h" className="font-display text-[56px] leading-none lg:text-[78px]">
          {SITE.tagline}
        </h2>
        <p className="mx-auto mt-[18px] max-w-[520px] text-[16.5px] leading-relaxed text-muted lg:mt-[26px] lg:text-[18px]">
          Upload your CV and watch your shortlist take shape in minutes. Free, and no application goes to a school until you sign it.
        </p>
        <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center sm:gap-3 lg:mt-9">
          <Link href={SIGNUP} className={pill("ink", "lg")}>
            Start free <ArrowRight className="size-4" aria-hidden />
          </Link>
          <a href={whatsappStartUrl(invite)} target="_blank" rel="noopener noreferrer" className={pill("outline", "lg")}>
            <MessageCircle className="size-[17px]" aria-hidden /> Start on WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}
