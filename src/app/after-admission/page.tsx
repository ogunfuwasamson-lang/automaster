import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { BreadcrumbJsonLd } from "@/components/seo/json-ld";
import { MoveTabs, OfferCompare, Planner } from "@/components/site/after-live";
import { Closing, SiteMark } from "@/components/site/bits";
import { destinationFor } from "@/lib/destinations";
import { PLACES, moneyText, today, trips } from "@/lib/site-content";
import { nextStart } from "@/lib/site-tools";

export const metadata: Metadata = {
  title: "After admission: visa, money and travel",
  description: "You got in. Pick your country and first day to see every date: the visa, proof of funds, flights and first weeks. Free with Ivyward once you’re admitted.",
  alternates: { canonical: "/after-admission" },
};
export const revalidate = 3600; // the plan counts from today

export default function AfterAdmission() {
  const day = today();
  return (
    <div className="site page">
      <BreadcrumbJsonLd items={[["Ivyward", "/"], ["After admission", "/after-admission"]]} />
      <SiteHeader signedIn={false} light />
      <main id="main" tabIndex={-1}>
        <Planner trips={trips()} today={day} start={nextStart(day)} mark={<SiteMark />} />
        <section className="blush sec">
          <div className="wrap">
            <h2 style={{ maxWidth: "12em" }}>What your agents do between the letter and the first class</h2>
            <MoveTabs />
          </div>
        </section>
        <section className="sec">
          <OfferCompare />
        </section>
        <section className="mist sec">
          <div className="wrap">
            <div className="headrow">
              <h2>What each country asks of you</h2>
              <p className="lead" style={{ maxWidth: "24em" }}>
                Times are typical, and change with the season. Ivyward checks yours.
              </p>
            </div>
            <div className="scroll" tabIndex={0} role="region" aria-label="Countries compared">
              <table className="land">
                <thead>
                  <tr>
                    {["Country", "Visa, start to finish", "Money to show", "Work while you study", "After you finish"].map((h) => (
                      <th key={h} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PLACES.map((p) => {
                    const d = destinationFor(p.name);
                    return (
                      <tr key={p.name}>
                        <th scope="row">
                          <Link href={`/guides/${p.guide}`}>{p.name}</Link>
                        </th>
                        <td>About {d.visaWeeks.wait + d.visaWeeks.processing} weeks</td>
                        <td>
                          {d.living ? (
                            <>
                              <strong>{moneyText(d.living.amount, d.living.currency)}</strong>
                              <br />
                              {d.living.note}
                            </>
                          ) : (
                            "Set by your school, on the I-20"
                          )}
                        </td>
                        <td>{d.work}</td>
                        <td>{d.postStudy}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
        <Closing tone="sky" photo="boxes" at="50% 30%" title="Already admitted? Bring your letter" text="Upload it, whoever helped you apply. Ivyward checks it, adds the school and starts your plan." cta="Upload my letter" />
      </main>
      <SiteFooter />
    </div>
  );
}
