import Link from "next/link";
import "@/app/site.css";
import { ThemeButton } from "@/components/theme";
import { Mark } from "@/components/wordmark";
import { SiteMenu } from "@/components/landing/site-menu";
import { HeaderBar, SiteLinks } from "@/components/landing/site-links";
import { SocialLinks } from "@/components/landing/social-icons";
import { CHANNELS, SITE } from "@/lib/site";
import { CHROME_STORE_URL } from "@/lib/chrome-store";
import { FEATURES } from "@/lib/features";

// the public site's header and footer, on every public page. the look is app/site.css (the .site class). `light`: a page
// that is always light, so there's no theme button; the library pages follow the visitor's theme. `over`: the header
// sits on the homepage's photo until the page moves
export function SiteHeader({ signedIn, light = false, over = false }: { signedIn: boolean; light?: boolean; over?: boolean }) {
  return (
    <div className={`site chrome${light || over ? "" : " themed"}`}>
      <HeaderBar over={over}>
        <div className="wrap">
          <Link className="logo" href="/" aria-label="Ivyward home">
            <Mark className="mark" />
            Ivyward
          </Link>
          <SiteLinks />
          {!light && !over && <ThemeButton />}
          {signedIn ? (
            <Link className="btn" href="/dashboard">
              Open Ivyward
            </Link>
          ) : (
            <>
              <Link className="signin" href="/login">
                Sign in
              </Link>
              <Link className="btn" href="/login?mode=signup">
                Start free
              </Link>
            </>
          )}
          <SiteMenu signedIn={signedIn} />
        </div>
      </HeaderBar>
    </div>
  );
}

type FooterLink = { label: string; href: string; external?: boolean; prefetch?: boolean };

const FOOTER: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: "/how-it-works" },
      { label: "After admission", href: "/after-admission" },
      { label: "Ivyward vs. a consultant", href: "/how-it-works#compare" },
      { label: "Pricing", href: "/pricing" },
      { label: "For families", href: "/families" },
      { label: "Add to Chrome", href: CHROME_STORE_URL, external: true },
      { label: "Questions", href: "/#faq" },
      { label: "Feedback and support", href: "https://ivyward.userjot.com", external: true },
      { label: "Roadmap", href: "https://ivyward.userjot.com/roadmap", external: true },
    ],
  },
  { title: "Features", links: FEATURES.map((f) => ({ label: f.nav, href: `/features/${f.slug}` })) },
  {
    title: "Find programmes",
    links: [
      { label: "Programme matcher", href: "/match" },
      { label: "Programmes by country", href: "/programmes" },
      { label: "Countries to study in", href: "/countries" },
      { label: "By home country", href: "/study-abroad" },
      { label: "How to apply, by university", href: "/universities" },
      { label: "School directory (US and UK)", href: "/schools" },
      { label: "Deadlines by month", href: "/deadlines" },
    ],
  },
  {
    title: "Scholarships",
    links: [
      { label: "All scholarships", href: "/scholarships" },
      { label: "Scholarship finder", href: "/tools/scholarship-finder" },
      { label: "Scholarship deadlines", href: "/scholarships/deadlines" },
      { label: "Deadline alerts", href: "/alerts" },
      { label: "5 scholarships a day on WhatsApp", href: CHANNELS.whatsapp, external: true },
    ],
  },
  {
    title: "Guides",
    links: [
      { label: "All guides", href: "/guides" },
      { label: "Application fee waivers", href: "/guides/how-to-get-application-fee-waivers" },
      { label: "Fully funded master's", href: "/guides/fully-funded-masters-scholarships-international-students" },
      { label: "Funded PhDs", href: "/guides/fully-funded-phd-how-funding-works" },
      { label: "2027 deadlines", href: "/guides/application-deadlines-2027-intake" },
      { label: "Glossary", href: "/glossary" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About Ivyward", href: "/about" },
      { label: "Ivyward in ChatGPT and Claude", href: "/ai" },
      { label: "Become an ambassador", href: "/ambassadors" },
      { label: "Creator partnership", href: "/creator", prefetch: false },
      { label: "Sign in", href: "/login" },
      { label: "Help and support", href: "/support" },
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Delete your account", href: "/delete-account" },
    ],
  },
];

const LANGUAGES: [string, string, string][] = [
  ["/fr", "fr", "Français"],
  ["/es", "es", "Español"],
  ["/pt", "pt", "Português"],
  ["/ar", "ar", "العربية"],
];

function FooterAnchor({ l }: { l: FooterLink }) {
  return l.external ? (
    <a href={l.href} target="_blank" rel="noopener">
      {l.label}
    </a>
  ) : (
    <Link href={l.href} prefetch={l.prefetch}>
      {l.label}
    </Link>
  );
}

// the footer: the brand and its channels, six groups of links (folded on a phone), then the small print
export function SiteFooter() {
  return (
    <div className="site chrome">
      <footer className="foot">
        <div className="wrap">
          <div className="brand">
            <div>
              <Link className="logo" href="/" aria-label="Ivyward home">
                <Mark className="mark" />
                Ivyward
              </Link>
              <p>{SITE.short}</p>
            </div>
            <SocialLinks />
          </div>
          <div className="groups">
            {FOOTER.map((col) => (
              <nav key={col.title} aria-label={col.title}>
                <p className="h">{col.title}</p>
                <ul>
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <FooterAnchor l={l} />
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
          <div className="folds">
            {FOOTER.map((col) => (
              <details key={col.title}>
                <summary>{col.title}</summary>
                <ul>
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <FooterAnchor l={l} />
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
          <div className="last">
            <span>Ivyward is a product of Flolyt Technology Limited</span>
            <span>Ivyward can’t promise an admission, a scholarship or a visa. Schools and governments decide.</span>
            <span className="langs">
              {LANGUAGES.map(([href, lang, label]) => (
                <Link key={href} href={href} hrefLang={lang} lang={lang}>
                  {label}
                </Link>
              ))}
            </span>
          </div>
          <p className="last photos">Application fees are paid to schools directly, and the agents ask for waivers first. Photos of people: Pexels.</p>
        </div>
      </footer>
    </div>
  );
}
