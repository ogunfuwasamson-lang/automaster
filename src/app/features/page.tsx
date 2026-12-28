import type { Metadata } from "next";
import Link from "next/link";
import { Band, Body, LibraryShell } from "@/components/library/library";
import { ItemListJsonLd } from "@/components/seo/json-ld";
import { FEATURES } from "@/lib/features";

export const metadata: Metadata = {
  title: "Features: what Ivyward's agents do",
  description:
    "What Ivyward's AI agents do: a checked shortlist, essays from your own facts, application forms filled in, fee waivers and funding, and your move after a yes.",
  alternates: { canonical: "/features" },
};

export default function Features() {
  return (
    <LibraryShell crumbs={[["Features", "/features"]]}>
      <ItemListJsonLd path="/features" name="What Ivyward's agents do" items={FEATURES.map((f) => [f.nav, `/features/${f.slug}`])} />
      <Band tone="blush" title="What the agents do, from shortlist to funding." art="telescope">
        <p>Every part of studying abroad, from your shortlist to your first day in school, with every step you approve kept with you.</p>
      </Band>
      <Body wide>
        <ul className="rows">
          {FEATURES.map((f) => (
            <li key={f.slug}>
              <Link className="r" href={`/features/${f.slug}`}>
                <span className="n">{f.title}</span>
                <span>{f.lead}</span>
                <span className="small">{f.nav}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Body>
    </LibraryShell>
  );
}
