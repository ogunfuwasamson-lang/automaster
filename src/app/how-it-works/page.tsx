import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { BreadcrumbJsonLd } from "@/components/seo/json-ld";
import { Closing, Pic } from "@/components/site/bits";
import { Road } from "@/components/site/how-live";

export const metadata: Metadata = {
  title: "How it works",
  description: "What happens after you sign up: Ivyward gets to know you, finds schools that could take you, drafts, fills in the forms you sign, and plans your move.",
  alternates: { canonical: "/how-it-works" },
};

type Chapter = { app: string; art: string; title: string; text: string; you: string[]; ivy: string[] };
const CHAPTERS: Chapter[] = [
  { app: "tell", art: "mic", title: "First, it gets to know you", text: "Send your CV and transcript, and Ivyward fills in your profile. Then tell it your stories, out loud if you like: what you built, what went wrong, what it cost you. That’s what your essays are made of.", you: ["Send two files, on the website or on WhatsApp", "Tell three or four stories in your own words"], ivy: ["Fills in the details every school asks for, once", "Asks which is right when two papers disagree"] },
  { app: "programme", art: "telescope", title: "Then it finds schools that could take you", text: "It opens each programme’s own page and notes the entry rules, closing date, fee and funding. Then it scores the fit against your grades and goals, and says what to check. If a page doesn’t say something, Ivyward tells you it doesn’t know.", you: ["Keep the ones you like, drop the rest"], ivy: ["Looks for funding at each one", "Asks for the application fee to be waived", "Puts every closing date on your calendar"] },
  { app: "essay", art: "book", title: "It drafts. You make it yours.", text: "Each essay starts from things you told Ivyward and papers you sent. Every claim is checked against them. If you can’t back one up, it’s marked.", you: ["Change the words until it sounds like you", "Check what the school says about AI help. Some limit it, and some ask you to say so"], ivy: ["Writes to each school’s question and word limit", "Redrafts when you ask"] },
  { app: "sign", art: "seal", title: "You sign. It goes in.", text: "You see the finished application first: every answer, essay and file. Once you sign, agents sign in to the school’s own form with your account, fill in each page and upload your documents.", you: ["Make your account on the school’s site, in two minutes", "Read it and sign", "Pay the school’s fee on its own page, if it wasn’t waived", "Tick the odd “I’m not a robot” box"], ivy: ["Fills in every page", "Keeps the login safe for you"] },
  { app: "messages", art: "postbox", title: "It keeps going while you wait", text: "Connect Gmail and it reads what your schools send: a missing paper, an interview, a decision. You hear about it on WhatsApp or by email, with the next step ready.", you: ["Say yes or no to each reply before it’s sent", "Practise your interview"], ivy: ["Drafts answers to schools", "Keeps applying for scholarships you match"] },
];

const TROUBLE: [string, string][] = [
  ["The form asks something new", "Ivyward asks you once. The answer is saved, so no other school has to ask."],
  ["The school’s site blocks robots", "The form opens in your own Chrome, with our free extension. Your agents type while you watch, and you press Submit."],
  ["You can’t prove a claim", "It’s marked in the draft. Show a paper for it, or take it out."],
  ["You change your mind", "One button pauses every agent. Emails wait a few minutes before they leave, so you can take one back."],
  ["The visa form comes up", "Your answers are prepared, but only you fill in and send a government form."],
  ["The answer is no", "Your profile and essays stay. Point them at the next intake without starting again."],
];

const WAYS = ["On your own", "With a chatbot", "With a consultant", "With Ivyward"];
const COMPARE: [string, string, string, string, string][] = [
  ["Finding programmes", "Hours on rankings and school pages", "Suggestions that may be out of date", "A list from experience, sometimes of partner schools", "Each one checked on its official page"],
  ["Essays", "From scratch, for every school", "A draft from whatever you type", "Edited over several calls", "Drafted from your facts, then checked"],
  ["The forms", "Every page, by you", "Can’t fill or send them", "Usually still you", "Filled in, with your files uploaded"],
  ["Fees and funding", "Up to you to ask", "Can word an email", "Advice on where to ask", "Waivers, aid and scholarships asked for"],
  ["After the offer", "Visa and travel on your own", "Answers when you ask", "Often ends here", "Visa, flight and first weeks planned"],
  ["Who signs", "You", "You", "You", "You"],
  ["Cost", "Your time", "Free, or a monthly plan", "Often hundreds of dollars or more", "Free to start, then credits"],
];

const Points = ({ title, list }: { title: string; list: string[] }) => (
  <div>
    <h3>{title}</h3>
    <ul>
      {list.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  </div>
);

export default function HowItWorks() {
  return (
    <div className="site page">
      <BreadcrumbJsonLd items={[["Ivyward", "/"], ["How it works", "/how-it-works"]]} />
      <SiteHeader signedIn={false} light />
      <main id="main" tabIndex={-1}>
        <section className="plain">
          <div className="wrap">
            <div className="withobj">
              <h1>What happens after you sign up</h1>
              <Pic src="art/seal" eager />
            </div>
            <p className="lead">You do the parts only you can do: tell your story, choose, sign. Agents do the searching, drafting, form filling and chasing, and show you their work.</p>
          </div>
        </section>
        <section className="chapters">
          <div className="wrap">
            <ol id="chapters">
              {CHAPTERS.map((c) => (
                <li key={c.app} data-app={c.app}>
                  <Pic src={`art/${c.art}`} className="ob" />
                  <h2>{c.title}</h2>
                  <p>{c.text}</p>
                  <div className="parts">
                    <Points title="You" list={c.you} />
                    <Points title="Ivyward" list={c.ivy} />
                  </div>
                </li>
              ))}
              <li data-app="move">
                <Pic src="art/suitcase" className="ob" />
                <h2>You’re in. Now it plans the move.</h2>
                <p>Offers compared by what you’d really pay, then the visa, the flight, first nights and your new city, on one dated plan.</p>
                <p style={{ marginTop: 22 }}>
                  <Link className="btn" href="/after-admission">
                    See the whole plan
                  </Link>
                </p>
              </li>
            </ol>
            <Road />
          </div>
        </section>
        <section className="dark sec">
          <div className="wrap">
            <div className="two" style={{ alignItems: "end" }}>
              <h2>When things don’t go to plan</h2>
              <p className="lead">University websites are awkward and rules change. This is what Ivyward does about it.</p>
            </div>
            <div className="quad" style={{ marginTop: "clamp(28px,4vw,56px)" }}>
              {TROUBLE.map(([t, d]) => (
                <div key={t}>
                  <h3>{t}</h3>
                  <p>{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="sec" id="compare">
          <div className="wrap">
            <h2 style={{ maxWidth: "13em", marginBottom: "clamp(24px,3vw,44px)" }}>Four ways to get through an application season</h2>
            <table className="cmp">
              <thead>
                <tr>
                  <td />
                  {WAYS.map((w, i) => (
                    <th key={w} scope="col" className={i === 3 ? "iv" : undefined}>
                      {w}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARE.map(([what, ...cells]) => (
                  <tr key={what}>
                    <th scope="row">{what}</th>
                    {cells.map((c, i) => (
                      <td key={WAYS[i]} data-l={WAYS[i]} className={i === 3 ? "iv" : undefined}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="small" style={{ marginTop: 18 }}>
              Consultants differ, and some do much more. If you want a person to coach you one to one, a good consultant is worth it, and you can use both.
            </p>
          </div>
        </section>
        <Closing tone="ox" photo="lawn" at="70% 50%" title="Send your CV tonight" text="Your shortlist starts while you sleep. The first application is free." />
      </main>
      <SiteFooter />
    </div>
  );
}
