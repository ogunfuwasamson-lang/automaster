import type { Metadata } from "next";
import { UNIVERSITIES } from "@/content/universities";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { Closing } from "@/components/site/bits";
import { SchoolIndex } from "@/components/site/lists-live";
import { PageTop, PhotoCredits, SitePage } from "@/components/site/shell";
import { schoolRows } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "How to apply to top universities from abroad",
  description:
    "How to apply to the universities international students choose most, from Harvard and Oxford to Toronto and TUM: deadlines, funding, fee waivers and visas.",
  alternates: { canonical: "/universities" },
};

export default function Universities() {
  const rows = schoolRows();
  return (
    <SitePage crumbs={[["Universities", "/universities"]]}>
      <ItemListJsonLd path="/universities" name="How to apply to universities" items={UNIVERSITIES.map((u) => [`How to apply to ${u.name}`, `/universities/${u.slug}`])} />
      <PageTop tone="blush" title="How to apply, one university at a time" art="key">
        <p className="lead" style={{ color: "#4d3640" }}>
          Which form they use, when it closes, what it costs, whether they waive the fee, and who gets funded.
        </p>
      </PageTop>
      <section className="sec" style={{ paddingTop: "clamp(30px,3.4vw,52px)" }}>
        <div className="wrap">
          <SchoolIndex list={rows} />
          <PhotoCredits slugs={rows.filter((r) => r.photo).map((r) => r.slug)} />
        </div>
      </section>
      <Closing tone="ox" photo="shelf" at="60% 30%" title="One application here is free" text="Ivyward checks the course, asks for the waiver, drafts the essay and fills in the form. You sign." />
    </SitePage>
  );
}
