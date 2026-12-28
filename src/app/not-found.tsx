import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { Band, Body, LinkList } from "@/components/library/library";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <div className="site page">
      <SiteHeader signedIn={false} light />
      <main id="main" tabIndex={-1}>
        <Band
          tone="sky"
          art="telescope"
          title="We can’t find that page"
          // the public home page: it opens Ivyward for anyone signed in, and crawlers don't follow a link into the app
          actions={
            <Link className="btn" href="/">
              Go to the home page
            </Link>
          }
        >
          <p>The link may be old, or the page has moved.</p>
        </Band>
        <Body wide>
          <LinkList
            items={[
              { href: "/scholarships", label: "Scholarships" },
              { href: "/programmes", label: "Programmes" },
              { href: "/countries", label: "Countries to study in" },
              { href: "/universities", label: "How to apply, by university" },
              { href: "/guides", label: "Guides" },
              { href: "/support", label: "Help and support" },
            ]}
          />
        </Body>
      </main>
      <SiteFooter />
    </div>
  );
}
