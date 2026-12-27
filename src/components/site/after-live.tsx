"use client";
import { useEffect, useRef, useState } from "react";
import { IPhone } from "@/components/site/bits";
import { dayText, grouped, tripPlan, type Trip, type TripStep } from "@/lib/site-tools";

// the after-admission page's tools: the dated plan, the parts of the move, and two example offers side by side

const FROM: [string, string][] = [["Lagos", "LOS"], ["Addis Ababa", "ADD"], ["Abuja", "ABV"], ["Accra", "ACC"], ["Nairobi", "NBO"], ["Kampala", "EBB"], ["Kigali", "KGL"], ["Douala", "DLA"], ["Cairo", "CAI"], ["Casablanca", "CMN"], ["Dhaka", "DAC"], ["Delhi", "DEL"], ["Karachi", "KHI"], ["Kathmandu", "KTM"], ["Colombo", "CMB"], ["Jakarta", "CGK"], ["São Paulo", "GRU"]];
const WHO: Record<TripStep["who"], string> = { you: "You", ivy: "Your agents", sch: "The school", emb: "The embassy" };
const weeks = (n: number) => `${n} week${n === 1 ? "" : "s"}`;

export function Planner({ trips, today, start, mark }: { trips: Trip[]; today: string; start: string; mark: React.ReactNode }) {
  const [from, setFrom] = useState("LOS");
  const [to, setTo] = useState("Canada");
  const [first, setFirst] = useState(start);
  const t = trips.find((x) => x.name === to) ?? trips[0];
  const plan = tripPlan(t, first, today);
  const months = new Map<string, TripStep[]>();
  plan?.steps.forEach((s) => months.set(s.date.slice(0, 7), [...(months.get(s.date.slice(0, 7)) ?? []), s]));
  const say = !plan
    ? "Pick your first day to see your dates."
    : plan.state === "late"
      ? "The visa date has passed. Apply this week, and ask your school about a later start."
      : plan.state === "soon"
        ? `The visa is close. Apply by ${dayText(plan.apply)}.`
        : `${grouped(plan.left)} days to go. The visa comes sooner than you think: apply by ${dayText(plan.apply)}.`;
  return (
    <>
      <section className="trip">
        <div className="wrap">
          <div>
            <h1>You got in. Let’s get you there.</h1>
            <p className="lead">Tell us your trip. We’ll work every date back from your first day, the way Ivyward does.</p>
            <div className="trip-in">
              <label className="field" htmlFor="p-from">
                Leaving from
                <select id="p-from" value={from} onChange={(e) => setFrom(e.target.value)}>
                  {FROM.map(([n, c]) => (
                    <option key={c} value={c}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field" htmlFor="p-to">
                Studying in
                <select id="p-to" value={to} onChange={(e) => setTo(e.target.value)}>
                  {trips.map((x) => (
                    <option key={x.name}>{x.name}</option>
                  ))}
                </select>
              </label>
              <label className="field" htmlFor="p-day">
                First day (orientation counts)
                <input type="date" id="p-day" value={first} min={today} onChange={(e) => setFirst(e.target.value)} />
              </label>
            </div>
          </div>
          <div className="ticket" aria-live="polite">
            {plan && (
              <>
                <div className="h">
                  <span>Your move</span>
                  {mark}
                </div>
                <div className="c">
                  <div>
                    <b>{from}</b>
                    {FROM.find(([, c]) => c === from)?.[0]}
                  </div>
                  <div>
                    <b>{t.air}</b>
                    {t.city}
                  </div>
                </div>
                <div className="cut" />
                <dl>
                  {([["Apply for the visa", plan.apply], ["Decision about", plan.decision], ["Land by", plan.land], ["First day", plan.first]] as const).map(([l, d]) => (
                    <div key={l}>
                      <dt>{l}</dt>
                      <dd>{dayText(d)}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            <p className="n">{say}</p>
          </div>
        </div>
      </section>
      <section className="sec" id="planner">
        <div className="wrap">
          <div className="headrow">
            <h2>Your road to {t.city}</h2>
            <ul className="who-key">
              {(Object.keys(WHO) as TripStep["who"][]).map((w) => (
                <li key={w} className={w}>
                  {WHO[w]}
                </li>
              ))}
            </ul>
          </div>
          <div className="road" aria-live="polite">
            {[...months].map(([m, list], i) => (
              <section key={m}>
                <h3>
                  {dayText(`${m}-15`, { month: "long" })}
                  {i === 0 || m.endsWith("-01") ? ` ${m.slice(0, 4)}` : ""}
                </h3>
                <ul>
                  {list.map((s) => (
                    <li key={`${s.date}${s.what}`} className={`${s.who}${s.key ? " key" : ""}`}>
                      <b>{Number(s.date.slice(8))}</b>
                      <span>
                        <span className="sr">{WHO[s.who]}: </span>
                        {s.href ? (
                          <a href={s.href} target="_blank" rel="noopener noreferrer">
                            {s.what}
                          </a>
                        ) : (
                          s.what
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="small" style={{ marginTop: 20 }}>
            Based on about {weeks(t.wait)} to get an appointment and {weeks(t.processing)} for a decision. Times differ by country and season. Once you’re admitted, Ivyward checks yours and moves the plan when they change.
          </p>
        </div>
      </section>
    </>
  );
}

const TABS: [string, string, string, string[], string][] = [
  ["Money", "threadasked", "Find the rest of the money", ["Adds up your real first year: tuition, rent, food, flights", "Asks the school for more aid, and to waive or delay the deposit", "Looks for scholarships only admitted students can get", "Drafts a letter to your employer, or someone you’ve worked with"], "You approve each one before it’s sent."],
  ["Visa", "visa", "Do the visa in the right order", ["Every step from the government’s own page, with a date", "How much money to show, for how long, and what counts", "Your answers prepared for you to copy across", "The city where you give your fingerprints, and how to book"], "You fill in and send the government’s form yourself."],
  ["Interview practice", "tell", "Say it out loud before it counts", ["Seven questions, one at a time, like the real thing", "After each answer: what worked, and what to say more clearly", "For visa interviews and admissions interviews"], "True answers only. That’s what gets visas."],
  ["Travel", "move", "Fly at the right time", ["Fares checked every morning, with a word when one drops", "A booking date that waits for your visa", "First nights near campus, and whether the school meets you at the airport"], "You book and pay on the airline’s page."],
  ["First weeks", "city", "Know the place before you land", ["A guide to your new city, ready two weeks before you go", "What’s on each week: career fairs, student groups, free things", "What your visa lets you work, and the number you need first"], "A tool to check any message that looks like a scam."],
];

export function MoveTabs() {
  const [i, setI] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) list.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
  }, [i]);
  const [name, screen, title, points, note] = TABS[i];
  return (
    <div className="tabs">
      <div
        className="tablist"
        role="tablist"
        aria-label="Parts of the move"
        aria-orientation="vertical"
        ref={list}
        onKeyDown={(e) => {
          const d = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.key];
          if (!d) return;
          e.preventDefault();
          moved.current = true;
          setI((i + d + TABS.length) % TABS.length);
        }}
      >
        {TABS.map((t, k) => (
          <button key={t[0]} type="button" role="tab" id={`tab-${k}`} aria-controls="move-panel" aria-selected={k === i} tabIndex={k === i ? 0 : -1} onClick={() => setI(k)}>
            {t[0]}
          </button>
        ))}
      </div>
      <div className="tabtext" id="move-panel" role="tabpanel" aria-labelledby={`tab-${i}`}>
        <h3>{title}</h3>
        <ul>
          {points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <p>{note}</p>
      </div>
      <IPhone screen={screen} alt={`The Ivyward app: ${name}`} />
    </div>
  );
}

const OFFERS = [
  { name: "Kingsbridge University", cost: 59_000, aid: 12_000 },
  { name: "Eastmere University", cost: 71_000, aid: 15_000 },
];

export function OfferCompare() {
  const [budget, setBudget] = useState(20_000);
  return (
    <div className="wrap two">
      <div>
        <h2>Two offers? Look at what you’d pay, not what they say.</h2>
        <p className="lead" style={{ marginTop: 18 }}>
          In this example the bigger scholarship still costs $9,000 more a year. Set what your family can manage and see what’s left to find.
        </p>
        <div className="slide" style={{ maxWidth: 480 }}>
          <label htmlFor="budget">
            <span>What your family can put in a year</span>
            <output htmlFor="budget">${grouped(budget)}</output>
          </label>
          <input type="range" id="budget" min={0} max={50_000} step={1_000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} style={{ ["--at" as string]: `${budget / 500}%` }} />
        </div>
      </div>
      <div className="offers" aria-live="polite">
        {OFFERS.map((o) => {
          const own = Math.min(budget, o.cost - o.aid);
          const gap = o.cost - o.aid - own;
          return (
            <div key={o.name} className="offer">
              <div className="h">
                <b>{o.name}</b>
                <span>${grouped(o.cost - o.aid)} a year after aid</span>
              </div>
              <div className="split" style={{ width: `${o.cost / 710}%` }}>
                <i className="aid" style={{ width: `${(o.aid / o.cost) * 100}%` }} />
                <i className="own" style={{ width: `${(own / o.cost) * 100}%` }} />
                <i className="gap" style={{ width: `${(gap / o.cost) * 100}%` }} />
              </div>
              <p>
                {gap ? (
                  <>
                    Still to find: <strong>${grouped(gap)}</strong>
                  </>
                ) : (
                  <strong>Covered</strong>
                )}
              </p>
            </div>
          );
        })}
        <div className="offer">
          <p className="keys">
            <span>
              <i style={{ background: "var(--leaf)" }} />
              Aid from the school
            </span>
            <span>
              <i style={{ background: "var(--sky-d)" }} />
              Your family
            </span>
            <span>
              <i style={{ background: "var(--ox)" }} />
              Still to find
            </span>
          </p>
          <p className="small" style={{ marginTop: 12 }}>
            Example schools and numbers. Bars show the full cost of one year.
          </p>
        </div>
      </div>
    </div>
  );
}
