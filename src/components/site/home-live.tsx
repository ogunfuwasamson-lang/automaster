"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IPhone, SIGNUP } from "@/components/site/bits";
import { START_KEY } from "@/lib/start-email";
import { loadRows, type Bar } from "@/lib/site-tools";

// the homepage's parts that answer a tap: the search, the paperwork list, the scholarship calendar, the year, the
// WhatsApp questions, the signing example and the last form

export function Chips<K extends string>({ items, on, pick, label }: { items: [K, string][]; on: K; pick: (k: K) => void; label: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {items.map(([k, t]) => (
        <button key={k} type="button" className="chip" aria-pressed={k === on} onClick={() => pick(k)}>
          {t}
        </button>
      ))}
    </div>
  );
}

// programmes go to the matcher (?goal=), scholarships to the finder (?citizenship=): a plain form, so it works before
// the page's scripts load
export function HeroSearch({ countries, country }: { countries: string[]; country: string }) {
  const [kind, setKind] = useState<"programmes" | "scholarships">("programmes");
  const programmes = kind === "programmes";
  return (
    <form className="ask" role="search" action={programmes ? "/match" : "/tools/scholarship-finder"}>
      <label className="sr" htmlFor="hero-kind">
        Look for
      </label>
      <select id="hero-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
        <option value="programmes">Programmes</option>
        <option value="scholarships">Scholarships</option>
      </select>
      {programmes ? (
        <>
          <label className="sr" htmlFor="hero-goal">
            What do you want to study?
          </label>
          <input id="hero-goal" name="goal" placeholder="What do you want to study?" autoComplete="off" />
        </>
      ) : (
        <>
          <label className="sr" htmlFor="hero-citizenship">
            Your citizenship
          </label>
          <select id="hero-citizenship" name="citizenship" defaultValue={country} className="grow">
            {countries.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </>
      )}
      <button className="btn" type="submit">
        Show me
      </button>
    </form>
  );
}

export function Paperwork() {
  const [n, setN] = useState<"4" | "8" | "12">("8");
  return (
    <>
      <div className="pick">
        <span aria-hidden>Applying to</span>
        <Chips label="Applying to" items={[["4", "4 schools"], ["8", "8 schools"], ["12", "12 schools"]]} on={n} pick={setN} />
      </div>
      <table className="ledger">
        <thead>
          <tr>
            <th scope="col">On your own</th>
            <th scope="col">With Ivyward</th>
          </tr>
        </thead>
        <tbody aria-live="polite">
          {loadRows(Number(n)).map(([count, what, done]) => (
            <tr key={what}>
              <th scope="row">
                <b>{count}</b> {what}
              </th>
              <td>{done}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export type Award = { slug: string; name: string; country: string; levels: string[]; when: string; bars: Bar[] };

export function AwardCalendar({ months, now, list }: { months: string[]; now: number; list: Award[] }) {
  return (
    <div className="cal" style={{ ["--now" as string]: `${(now / 12) * 100}%` }}>
      <div className="m" aria-hidden>
        <span />
        <div>
          {months.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
      </div>
      {list.map((s) => (
        <Link key={s.slug} href={`/scholarships/${s.slug}`}>
          <span>
            <b>{s.name}</b>
            <small>{s.country}</small>
          </span>
          <span className="bar">
            {s.bars.map((b) => (
              <i key={b.from} className={b.now ? "now" : ""} style={{ left: `${(b.from / 12) * 100}%`, width: `${((b.to - b.from) / 12) * 100}%` }} />
            ))}
            <span className="sr">{s.when}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

type Level = "Bachelor" | "Master" | "PhD";

export function HomeAwards({ months, now, awards, from, country }: { months: string[]; now: number; awards: Award[]; from: { name: string; href: string; title: string }[]; country: string }) {
  const [level, setLevel] = useState<Level>("Master");
  const [home, setHome] = useState(country);
  const match = awards.filter((a) => a.bars.length && a.levels.some((l) => l.includes(level)));
  // the next six to close, then two that open later: the two students ask about most, when they're among them
  const asked = (a: Award) => (/^(chevening|daad)$/.test(a.slug) ? 0 : 1);
  const open = match.filter((a) => a.bars[0].from < 5).sort((a, b) => a.bars[0].to - b.bars[0].to).slice(0, 6);
  const later = match.filter((a) => a.bars[0].from >= 5).sort((a, b) => asked(a) - asked(b) || a.bars[0].from - b.bars[0].from).slice(0, 2);
  const guide = from.find((f) => f.name === home) ?? from[from.length - 1];
  return (
    <>
      <div className="filters">
        <Chips<Level> label="Your level" items={[["Bachelor", "Bachelor’s"], ["Master", "Master’s"], ["PhD", "PhD"]]} on={level} pick={setLevel} />
        <label className="field inline" htmlFor="home-from">
          I’m from
          <select id="home-from" value={guide.name} onChange={(e) => setHome(e.target.value)}>
            {from.map((f) => (
              <option key={f.name}>{f.name}</option>
            ))}
          </select>
        </label>
      </div>
      <AwardCalendar months={months} now={now} list={[...open, ...later]} />
      <div className="calfoot">
        <p>
          Which of these can you apply for? Read{" "}
          <Link className="link" href={guide.href}>
            {guide.title}
          </Link>
        </p>
        <Link className="btn" href="/scholarships">
          See all scholarships
        </Link>
      </div>
    </>
  );
}

// an example student's year in the phone app: [stop, month, title, screen, scene, what Ivyward did, what Ada did]
const YEAR: [string, string, string, string, string, string, string][] = [
  ["About you", "September", "She tells her story out loud", "tell", "garran", "Turned what she said into notes she can check, and filled in her profile from her CV.", "Talked for ten minutes. No blank page."],
  ["Shortlist", "October", "Schools that fit, side by side", "shortlist", "harbourview", "Read each school’s own page for the rules, the fee and the funding.", "Kept the ones she liked."],
  ["Essays", "November", "Every line comes from her", "essay", "kingsbridge", "Drafted it from her stories, and marked where each fact came from.", "Changed one sentence, then approved it."],
  ["Fee waiver", "November", "The $75 fee, waived", "thread", "northfield", "Asked the school, waited for the answer, then finished the form.", "Paid nothing."],
  ["Sign", "December", "She signs with her face", "sign", "kingsbridge", "Put the whole application in one place to read.", "Read it, signed it, sealed it with Face ID."],
  ["The form", "December", "The form fills itself in", "formlive", "halden", "Typed every answer into the school’s own site.", "Watched. Pressed Submit herself."],
  ["Interview", "January", "A school wants to meet her", "email", "eastmere", "Read the email, checked her calendar and wrote the reply.", "Picked Friday at 14:00."],
  ["Offer", "March", "“They’d love to have you”", "threadasked", "yes", "Compared what each offer would really cost.", "Told her mother first."],
  ["Visa", "June", "The visa, one step at a time", "visa", "route", "Listed every step, with dates and the official page.", "Sent the government’s form herself."],
  ["Move", "August", "98 days, then 97", "move", "city", "Watched fares, found a room, counted down.", "Booked the flight on the airline’s page."],
  ["First weeks", "September", "She already has plans on Friday", "city", "street", "Found the dinner, the careers fair and the nearest bank.", "Went to class."],
];
const SKY_AT: Record<string, string> = { yes: "50% 66%", street: "50% 52%" };

export function Year() {
  const [i, setI] = useState(0);
  const [seen, setSeen] = useState<number[]>([0]); // the last two scenes, so one fades in over the other
  const [, when, title, screen, , them, her] = YEAR[i];
  const go = (n: number) => {
    const next = (n + YEAR.length) % YEAR.length;
    setI(next);
    setSeen((s) => [...s.filter((x) => x !== next).slice(-1), next]);
  };
  return (
    <>
      <div className="skies" aria-hidden>
        {seen.map((k) => {
          const sky = YEAR[k][4];
          return <div key={k} className={sky === "street" ? "busy" : ""} style={{ backgroundImage: `${sky === "street" ? "var(--veil)," : ""}url(/site/art/${sky}.webp)`, backgroundPosition: SKY_AT[sky] }} />;
        })}
      </div>
      <div className="wrap">
        <div className="top">
          <h2 id="year-h">See a whole year of it</h2>
          <p className="lead">Follow Ada, an example student, from her first story to her first class. This is the new Ivyward app, coming soon to iPhone and Android.</p>
        </div>
        <div className="track">
          <label className="sr" htmlFor="when">
            Point in the year
          </label>
          <input type="range" id="when" min={0} max={YEAR.length - 1} value={i} onChange={(e) => go(Number(e.target.value))} aria-valuetext={`${when}: ${title}`} style={{ ["--at" as string]: `${(i / (YEAR.length - 1)) * 100}%` }} />
          <div className="ticks">
            {YEAR.map((y, k) => (
              <button key={y[0]} type="button" onClick={() => go(k)} aria-current={k === i ? "step" : undefined}>
                {y[0]}
              </button>
            ))}
          </div>
        </div>
        <div className="stage" aria-live="polite">
          <div>
            <p className="when">{when}</p>
            <h3>{title}</h3>
            <div className="who">
              <div>
                <b>Ivyward</b>
                <span>{them}</span>
              </div>
              <div>
                <b>Ada</b>
                <span>{her}</span>
              </div>
            </div>
            <div className="step">
              <button className="btn white" type="button" onClick={() => go(i + 1)}>
                {i < YEAR.length - 1 ? "Next" : "Start again"}
              </button>
              {i > 0 && (
                <button className="btn line" type="button" onClick={() => go(i - 1)}>
                  Back
                </button>
              )}
            </div>
          </div>
          <IPhone key={screen} screen={screen} alt={`The Ivyward app in ${when}: ${title}`} />
          <div />
        </div>
      </div>
    </>
  );
}

const TALK = {
  next: ["What’s next?", "What should I do next?", "One thing today: read and sign Kingsbridge. It takes about 10 minutes, and it closes in 9 days. I’ve marked the line to check."],
  free: ["Is it free?", "Is it free or do you charge?", "Your first application is free. You get 25 credits when you join, and an application uses 10. After that you buy more only if you want to."],
  gpa: ["My GPA is 3.3", "My GPA is 3.3. Is that bad?", "No. Plenty of programmes take 3.3, and some big scholarships set no minimum grade of their own. I’ll show you the ones that fit, and say so when one is a stretch."],
  sign: ["Can I sign here?", "Can I sign here?", "Yes. I’ll send you the finished application as a PDF. Read it, then tap Sign. Nothing goes to the school before that."],
} as const;

export function Talk({ mark }: { mark: React.ReactNode }) {
  const [k, setK] = useState<keyof typeof TALK>("next");
  return (
    <div className="chat">
      <div className="chat-h">
        {mark}
        <b>Ivyward</b>
      </div>
      <div className="talk" aria-live="polite">
        <p key={`${k}-q`} className="msg me">
          {TALK[k][1]}
        </p>
        <p key={`${k}-a`} className="msg">
          {TALK[k][2]}
        </p>
      </div>
      <Chips label="Questions to try" items={(Object.keys(TALK) as (keyof typeof TALK)[]).map((x) => [x, TALK[x][0]])} on={k} pick={setK} />
    </div>
  );
}

const TICKS = ["I’ve read my essay, and it’s in my words", "My grades and dates are right", "My two referees know they’ll be asked"];

// what signing looks like, with an example application. nothing is sent from here
export function SignExample() {
  const [ticks, setTicks] = useState([false, false, false]);
  const [sent, setSent] = useState(false);
  const left = ticks.filter((t) => !t).length;
  const say = sent ? "Signed. Now the agents can fill in the school’s form and send it." : left === 3 ? "Try it: tick all three to sign." : left ? `${left} left to tick.` : "Ready when you are.";
  return (
    <form
      className="ui packet"
      onSubmit={(e) => {
        e.preventDefault();
        if (sent) setTicks([false, false, false]);
        setSent(!sent);
      }}
    >
      <div className="pk-h">
        <p className="t">Sign your Kingsbridge application</p>
        <p>2 essays, 41 answers, 5 documents</p>
      </div>
      <div style={{ marginTop: 14 }}>
        {TICKS.map((t, i) => (
          <label key={t}>
            <input type="checkbox" checked={ticks[i]} disabled={sent} onChange={(e) => setTicks(ticks.map((x, k) => (k === i ? e.target.checked : x)))} />
            <span>{t}</span>
          </label>
        ))}
      </div>
      <div className="ink">
        <em>{sent ? "Ada" : ""}</em>
        <span>{sent ? "Signed just now" : "Your signature"}</span>
      </div>
      <button className="btn" type="submit" disabled={left > 0}>
        {sent ? "Undo" : "Sign and send"}
      </button>
      <p className="s" role="status" style={{ marginTop: 12 }}>
        {say}
      </p>
    </form>
  );
}

// the last form carries the address to the sign-in page through this browser's own storage, never in the web address
export function JoinForm({ whatsapp }: { whatsapp: React.ReactNode }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  return (
    <form
      className="form"
      action="/login"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          sessionStorage.setItem(START_KEY, email.trim());
        } catch {}
        router.push(SIGNUP);
      }}
    >
      <label className="field" htmlFor="join-email">
        Email
        <input id="join-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <button className="btn" type="submit">
        Start free
      </button>
      {whatsapp}
      <p className="small">25 credits, no card. You need to be 16 or older.</p>
    </form>
  );
}
