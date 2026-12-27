import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { BreadcrumbJsonLd } from "@/components/seo/json-ld";
import { Closing, Pic, SiteMark } from "@/components/site/bits";
import { FamilyNote } from "@/components/site/families-live";
import { destinationFor, roughUsd } from "@/lib/destinations";
import { PLACES, moneyText } from "@/lib/site-content";
import { CONTACT } from "@/lib/site";

export const metadata: Metadata = {
  title: "For families",
  description: "For the parent or relative helping someone study abroad: what Ivyward does, the money each country asks to see for a visa, and how to spot a scam.",
  alternates: { canonical: "/families" },
};

export default function Families() {
  const places = PLACES.map((p) => ({ name: p.name, d: destinationFor(p.name) }));
  const usd = (l: { amount: number; currency: string }) => roughUsd(l.amount, l.currency) ?? 0;
  const money = places.flatMap(({ name, d }) => (d.living ? [{ name, living: d.living }] : [])).sort((a, b) => usd(a.living) - usd(b.living));
  const top = Math.max(...money.map((m) => usd(m.living)));
  return (
    <div className="site page">
      <BreadcrumbJsonLd items={[["Ivyward", "/"], ["For families", "/families"]]} />
      <SiteHeader signedIn={false} light />
      <main id="main" tabIndex={-1}>
        <section className="sky letterpage">
          <div className="wrap">
            <article className="letter">
              <Pic src="art/postbox" className="stamp" eager />
              <h1>To the person helping them get there</h1>
              <p>Someone you love wants to study abroad. You may be paying for it, or worrying about it, or both. Here is what we do, in plain words.</p>
              <p>Ivyward is software. It finds universities and scholarships that fit your child, prepares the applications from their own grades and story, and sends them once your child has read and signed each one. If a university says yes, it helps with the visa, the flight and the first weeks.</p>
              <p>We don’t choose for them, and we don’t promise a place or a visa. The university decides, and so does the embassy. What we can do is help the right papers go in on time.</p>
              <p>The first application is free. After that, your child buys credits when they need them. School fees and visa fees never come to us.</p>
              <p>If anything is unclear, write to us. A person will answer.</p>
              <p className="sign">
                <SiteMark />
                <span>
                  The Ivyward team
                  <br />
                  <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
                </span>
              </p>
            </article>
            <figure>
              <Pic src="img/selfie" alt="A graduate in a gown taking a selfie with her proud mother" eager />
            </figure>
          </div>
        </section>
        <section className="sec" id="money">
          <div className="wrap">
            <div className="headrow">
              <h2>The money to show for a visa</h2>
              <p className="lead" style={{ maxWidth: "25em" }}>
                Governments want to see that living costs are covered. Tuition is usually on top.
              </p>
            </div>
            <ul className="bars">
              {money.map(({ name, living }) => (
                <li key={name}>
                  <a href={living.url} target="_blank" rel="noopener noreferrer">
                    <b>{name}</b>
                    <span className="b">
                      <i style={{ width: `${(usd(living) / top) * 70}%` }} />
                      {moneyText(living.amount, living.currency)}
                    </span>
                    <small>{living.note[0].toUpperCase() + living.note.slice(1)}</small>
                  </a>
                </li>
              ))}
              <li>
                <a href={destinationFor("United States").visaUrl} target="_blank" rel="noopener noreferrer">
                  <b>United States</b>
                  <span>The school sets it</span>
                  <small>The amount is written on a form called the I-20</small>
                </a>
              </li>
            </ul>
            <p className="small" style={{ marginTop: 20 }}>
              Shown in each country’s own money. The bar compares them in US dollars at rough rates. Amounts change, often once a year, so check the official page before you move anything.
            </p>
          </div>
        </section>
        <section className="photo warn">
          <Pic src="img/red" alt="A student with a red folder in the sun outside an old European building" at="60% 30%" />
          <div className="wrap">
            <h2>If someone asks you for money and says they’re us, it isn’t us</h2>
            <ul>
              <li>We never ask for school fees, visa fees or a “processing” payment.</li>
              <li>Real scholarships don’t charge you to apply or to collect the money.</li>
              <li>Nobody can sell you an admission or a visa.</li>
              <li>The only thing we sell is credits, bought from your child’s own account.</li>
            </ul>
            <p style={{ marginTop: 24 }}>
              <Link className="btn white" href="/guides/scholarship-and-admission-scams">
                How to spot a scam
              </Link>
            </p>
          </div>
        </section>
        <section className="sec" id="note">
          <FamilyNote />
        </section>
        <Closing tone="blush" photo="mum" at="50% 20%" title="Let them try it once" text="The first application is free, so you can both see how it works before anyone pays." />
      </main>
      <SiteFooter />
    </div>
  );
}
