import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { ThemeButton } from "@/components/theme";
import { Wordmark } from "@/components/wordmark";
import { SiteMenu } from "@/components/landing/site-menu";
import { SITE_NAV } from "@/components/landing/site-nav";
import { SocialLinks } from "@/components/landing/social-icons";
import { CHANNELS, SITE } from "@/lib/site";
import { CHROME_STORE_URL } from "@/lib/chrome-store";
import { FEATURES } from "@/lib/features";

// the public site's header and footer, shared by the landing, pricing and library pages
export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="glass sticky top-0 z-30 border-b border-line">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 pl-5 pr-3 sm:px-5">
        <Wordmark />
        <nav aria-label="Main" className="hidden items-center gap-1 text-[15px] text-muted md:flex">
          {SITE_NAV.map(([href, label]) => (
            <Link key={href} href={href} className={`px-3 py-2 hover:text-foreground ${href === "/universities" ? "hidden lg:inline" : ""}`}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeButton />
          {signedIn ? (
            <Link href="/dashboard" className="hidden min-h-11 items-center whitespace-nowrap rounded-full bg-ink px-5 text-[15px] font-semibold text-on-ink transition-opacity hover:opacity-90 sm:inline-flex">
              Open Ivyward
            </Link>
          ) : (
            <>
              <Link href="/login" className="hidden min-h-11 items-center px-3 text-[15px] font-medium hover:text-brand sm:inline-flex">
                Sign in
              </Link>
              <Link href="/login?mode=signup" className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-ink px-[18px] text-[15px] font-semibold text-on-ink transition-opacity hover:opacity-90 sm:px-5">
                Start free
              </Link>
            </>
          )}
          <SiteMenu signedIn={signedIn} />
        </div>
      </div>
    </header>
  );
}

type FooterLink = { label: string; href: string; external?: boolean; prefetch?: boolean };

const FOOTER: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: "/#how" },
      { label: "Ivyward vs. a consultant", href: "/#compare" },
      { label: "Pricing", href: "/pricing" },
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

function FooterAnchor({ l, className }: { l: FooterLink; className: string }) {
  return l.external ? (
    <a href={l.href} target="_blank" rel="noopener" className={className}>
      {l.label}
    </a>
  ) : (
    <Link href={l.href} prefetch={l.prefetch} className={className}>
      {l.label}
    </Link>
  );
}

// the footer: the brand and its channels, six columns of links (folded into sections on a phone), then the small print
export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto max-w-6xl px-5 pt-11 lg:pt-14">
        <div className="flex flex-col gap-5 border-b border-line pb-7 sm:flex-row sm:items-end sm:justify-between sm:gap-6 lg:pb-9">
          <div>
            <Wordmark small />
            <p className="mt-3 max-w-[400px] text-[14.5px] leading-relaxed text-muted">{SITE.short}</p>
          </div>
          <SocialLinks />
        </div>
        {/* a phone: one section per column, closed until tapped */}
        <div className="md:hidden">
          {FOOTER.map((col) => (
            <details key={col.title} className="group border-b border-line">
              <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between text-[15.5px] font-semibold [&::-webkit-details-marker]:hidden">
                {col.title}
                <ChevronDown className="size-[18px] text-muted transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <ul className="-mt-1 pb-2.5 text-[15px] text-muted">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <FooterAnchor l={l} className="block py-2.5 hover:text-foreground" />
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
        <div className="hidden gap-x-6 gap-y-9 pt-9 text-[14px] md:grid md:grid-cols-3 lg:grid-cols-6">
          {FOOTER.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className="font-semibold">{col.title}</p>
              <ul className="mt-3.5 flex flex-col gap-2.5 text-muted">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <FooterAnchor l={l} className="hover:text-foreground" />
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="mt-6 text-[13px] text-muted md:mt-11">Ivyward is a product of Flolyt.</p>
      </div>
      <div className="mt-5 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2.5 px-5 pb-7 pt-4 text-[13px] text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-5 sm:pb-5">
          <p>Application fees are paid to schools directly. Agents ask for waivers first.</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {LANGUAGES.map(([href, lang, label]) => (
              <Link key={href} href={href} hrefLang={lang} lang={lang} className="inline-flex min-h-11 items-center hover:text-foreground sm:min-h-0">
                {label}
              </Link>
            ))}
          </p>
        </div>
      </div>
    </footer>
  );
}
