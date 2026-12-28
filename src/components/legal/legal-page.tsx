import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { Band, Body } from "@/components/library/library";
import { CONTACT } from "@/lib/site";

export { CONTACT };

// how legal text is set: serif section headings, roomy paragraphs and bulleted lists (also used inside the creator
// application's terms box)
export const LEGAL_PROSE = "space-y-8 text-[15.5px] leading-relaxed text-foreground/90 [&_a]:text-brand [&_a:hover]:underline [&_h2]:font-serif [&_h2]:text-[24px] [&_h2]:leading-snug [&_li]:mt-1.5 [&_p]:mt-3 [&_strong]:font-semibold [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5";

// the privacy policy, terms, support and the other plain pages: the public site's header and footer, and the text
export function LegalPage({ title, updated, children }: { title: string; updated?: string; children: ReactNode }) {
  return (
    <div className="site page">
      <SiteHeader signedIn={false} light />
      <main id="main" tabIndex={-1}>
        <Band tone="mist" title={title} meta={updated ? <p>Last updated {updated}</p> : null} />
        <Body>
          <div className="legal">{children}</div>
        </Body>
      </main>
      <SiteFooter />
    </div>
  );
}

export function Contact() {
  return (
    <>
      Write to{" "}
      <a href={`mailto:${CONTACT}`} className="text-brand hover:underline">
        {CONTACT}
      </a>
      .
    </>
  );
}
