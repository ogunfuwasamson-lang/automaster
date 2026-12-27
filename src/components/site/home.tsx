import Link from "next/link";
import { HeroSearch, HomeAwards, JoinForm, Paperwork, SignExample, Talk, Year, type Award } from "@/components/site/home-live";
import { Answers, Pic, SIGNUP, SiteMark, WhatsAppLink } from "@/components/site/bits";
import type { HomePrices } from "@/lib/home-page";
import { CREDITS } from "@/lib/credit-prices";
import { LIBRARY, grouped } from "@/lib/site-tools";
import { CONTACT } from "@/lib/site";

// the homepage, section by section (app/page.tsx puts them in order). examples (Ada, Kingsbridge, Eastmere, Northfield,
// Halden) are said to be examples; every number about the library comes from lib/site-tools and src/content

export function Hero({ countries, country, invite }: { countries: string[]; country: string; invite: string | null }) {
  return (
    <section className="photo hero home-top" aria-labelledby="hero">
      <Pic src="img/news" alt="A student on a park bench smiling at a message on his phone" eager />
      <div className="wrap">
        <h1 id="hero" style={{ maxWidth: "7.3em" }}>From your first application to your first day in school</h1>
        <p className="lead">Study abroad, with a plan. Find programmes and funding, prepare your applications, and plan your move. Ivyward’s AI agents help you through each step.</p>
        <HeroSearch countries={countries} country={country} />
        <p className="under">
          <Link className="link" href={SIGNUP}>
            Start free, no card
          </Link>
          <WhatsAppLink className="link" invite={invite}>
            Start on WhatsApp
          </WhatsAppLink>
        </p>
        <div className="ui note">
          <p className="from">
            <SiteMark />
            <span>Ivyward, just now</span>
          </p>
          <p className="t">You’re admitted</p>
          <p>Eastmere would love to have you this September, with $15,000 a year towards your fees.</p>
        </div>
      </div>
    </section>
  );
}

export function Proof({ scholarships, guides }: { scholarships: number; guides: number }) {
  return (
    <section className="proof" aria-label="What’s inside">
      <ul className="wrap">
        <li>
          <b>Over {grouped(LIBRARY.programmes)} programmes</b> checked on official pages
        </li>
        <li>
          <b>Over {LIBRARY.universities} universities</b> in more than {LIBRARY.countries} countries
        </li>
        <li>
          <b>{scholarships} big scholarships</b> with their usual dates
        </li>
        <li>
          <b>{guides} guides</b> all free to read
        </li>
      </ul>
    </section>
  );
}

export function Load() {
  return (
    <section className="load" id="compare" aria-labelledby="load-h">
      <Pic src="img/desk" alt="A student working alone at her desk, with a laptop and a stack of papers" />
      <div className="body">
        <h2 id="load-h">You have the grades. The paperwork is what stops you.</h2>
        <Paperwork />
        <p className="left">What’s left for you: tell your story, read, and sign.</p>
        <p className="small">
          Fees counted at ${LIBRARY.middleFee} each, the middle fee among the {grouped(LIBRARY.feeCount)} programmes on our list that publish one.
        </p>
      </div>
    </section>
  );
}

export function Scholarships(p: { months: string[]; now: number; awards: Award[]; from: { name: string; href: string; title: string }[]; country: string }) {
  return (
    <section className="sky sec" id="scholarships" aria-labelledby="sch-h">
      <div className="wrap">
        <div className="two" style={{ alignItems: "end", marginBottom: "clamp(26px,3vw,44px)" }}>
          <div className="withobj">
            <h2 id="sch-h">“Can I get a full scholarship?”</h2>
            <Pic src="art/medal" />
          </div>
          <p className="lead" style={{ color: "#27343f" }}>
            It’s what students ask us most. Some of you can, if you apply for the right ones before they close. Here’s when the big ones usually take applications.
          </p>
        </div>
        <HomeAwards {...p} />
        <div className="three">
          <div>
            <h3>Before you apply</h3>
            <p>Ivyward asks each school to drop its application fee, and waits for the answer before you pay.</p>
          </div>
          <div>
            <h3>While you apply</h3>
            <p>It matches you to scholarships, drafts the essays from your own story, and you sign.</p>
          </div>
          <div>
            <h3>After you’re admitted</h3>
            <p>It asks the school for more aid and looks for awards only admitted students can get.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function YearSection() {
  return (
    <section className="year" id="how" aria-labelledby="year-h">
      <Year />
    </section>
  );
}

export function OnWhatsApp({ invite }: { invite: string | null }) {
  return (
    <section className="sec" aria-labelledby="wa-h">
      <div className="wrap two wa">
        <div>
          <h2 id="wa-h">No laptop? Use WhatsApp.</h2>
          <p className="lead" style={{ marginTop: 18 }}>
            Send a photo of your transcript. Answer a few questions. Read your finished application and sign it, all in the chat.
          </p>
          <p style={{ marginTop: 26 }}>
            <WhatsAppLink className="btn" invite={invite}>
              Say hi on WhatsApp
            </WhatsAppLink>
          </p>
          <p className="small" style={{ marginTop: 16 }}>
            You can write STOP at any time.
          </p>
        </div>
        <Talk mark={<SiteMark />} />
      </div>
    </section>
  );
}

export function After() {
  return (
    <>
      <section className="photo after" id="move" aria-labelledby="after-h">
        <Pic src="img/fly" alt="A student in a long coat smiling as he wheels a suitcase through an airport walkway" at="62% 30%" />
        <div className="wrap">
          <h2 id="after-h">Getting in is only halfway</h2>
          <p className="lead">Then comes the money, the visa, the flight, and a city you’ve never seen. Most help stops at the offer letter. Ivyward plans the rest, working back from your first class. That part is free.</p>
          <p style={{ marginTop: 28 }}>
            <Link className="btn white" href="/after-admission">
              Plan my move
            </Link>
          </p>
        </div>
      </section>
      <section className="trio" aria-label="After you’re admitted">
        <div className="wrap">
          <div style={{ background: "#dfe3fb" }}>
            <h3>“What do I do for the visa?”</h3>
            <p>Every step in order, with its date and the government’s own page. Your answers are ready to copy across.</p>
            <Pic src="art/passport" className="obj" />
          </div>
          <div className="view" style={{ backgroundImage: "url(/site/art/city.webp)", color: "#fff" }}>
            <h3>“When do I fly?”</h3>
            <p>Your whole move counted down to your first class, with fares checked every morning.</p>
          </div>
          <div className="view sky2" style={{ backgroundImage: "linear-gradient(var(--day) 0 34%,transparent 47%),url(/site/art/street.webp)" }}>
            <h3>“What will it be like?”</h3>
            <p>People to meet, things to do and what to sort out first, before you’ve even landed.</p>
          </div>
        </div>
      </section>
    </>
  );
}

const REAL: [string, string][] = [
  ["Where do my applications go?", "Onto the university’s own form. You keep the account they were sent from, so you can sign in and look."],
  ["Can it apply without me knowing?", "No. You read the finished application and sign it. Without your signature, nothing goes."],
  ["Do you promise an admission?", "No. The university decides, and the embassy decides on the visa. Anyone who promises you either is lying."],
  ["What happens to my documents?", "They’re used for your applications. They’re never sold, and never used to train AI models. Ask us to delete them and we will."],
];

export function Real() {
  return (
    <section className="sec" aria-labelledby="real-h">
      <div className="wrap">
        <h2 id="real-h" style={{ maxWidth: "12em" }}>
          “Is this real?” Fair question.
        </h2>
        <div className="real">
          <dl>
            {REAL.map(([q, a]) => (
              <div key={q}>
                <dt>{q}</dt>
                <dd>{a}</dd>
              </div>
            ))}
          </dl>
          <SignExample />
        </div>
      </div>
    </section>
  );
}

// the first application is free, then one price: the visitor's own, never a list of prices (lib/home-page)
export function FirstFree({ prices, more }: { prices: HomePrices; more: string }) {
  return (
    <section className="blush sec" id="pricing" aria-labelledby="price-h">
      <div className="wrap">
        <div className="two">
          <div>
            <h2 id="price-h">Your first application is free</h2>
            <p className="lead" style={{ marginTop: 16, color: "#4d3640" }}>
              You get {CREDITS.welcome} credits when you join, with no card. A credit pays for a piece of work, and this is how far {CREDITS.welcome} go.
            </p>
          </div>
          <div>
            <Pic src="art/stack25" className="coins" alt="25 gold credits in three stacks: ten, ten and five" />
            <div className="gatekey">
              <div>
                <b>10 to look</b>
                <span>One checks one programme on its official page</span>
              </div>
              <div>
                <b>10 to apply</b>
                <span>Your application written, filled in and sent</span>
              </div>
              <div>
                <b>5 to spare</b>
                <span>For funding requests, or more checks</span>
              </div>
            </div>
          </div>
        </div>
        <p className="say">
          Need more? {prices.where ? `In ${prices.where}, ` : ""}
          {more}
        </p>
        <p style={{ marginTop: 20 }}>
          <Link className="link" href="/pricing">
            Work out what yours would cost
          </Link>
        </p>
      </div>
    </section>
  );
}

export function Questions({ featured, more }: { featured: [string, string][]; more: [string, string][] }) {
  return (
    <section className="mist sec faq" id="faq" aria-labelledby="faq-h">
      <div className="wrap">
        <div className="headrow">
          <h2 id="faq-h">What students ask us</h2>
          <p>
            Or ask a person:{" "}
            <a className="link" href={`mailto:${CONTACT}`}>
              {CONTACT}
            </a>
          </p>
        </div>
        <Answers list={featured} />
        <details className="moreq">
          <summary>More questions ({more.length})</summary>
          <Answers list={more} />
        </details>
      </div>
    </section>
  );
}

export function Join({ invite }: { invite: string | null }) {
  return (
    <section className="photo join" id="start" aria-labelledby="start-h">
      <Pic src="img/mum" alt="A graduate in cap and gown and her mother, cheek to cheek" />
      <div className="wrap">
        <div>
          <h2 id="start-h">Someone is waiting to be this proud of you</h2>
          <p className="lead" style={{ marginTop: 18 }}>
            Start with your CV, or just your name. The first application is free.
          </p>
        </div>
        <JoinForm
          whatsapp={
            <WhatsAppLink className="btn quiet" invite={invite}>
              Start on WhatsApp
            </WhatsAppLink>
          }
        />
      </div>
    </section>
  );
}
