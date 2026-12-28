import Link from "next/link";
import type { ReactNode } from "react";
import "@/app/site.css";
import { HeaderBar } from "@/components/landing/site-links";
import { Faq, Related, ShortAnswer, Sources } from "@/components/library/library";
import { BreadcrumbJsonLd } from "@/components/seo/json-ld";
import { Closing, SIGNUP } from "@/components/site/bits";
import { Mark } from "@/components/wordmark";
import { L } from "@/content/i18n/labels";
import type { Lang } from "@/content/i18n/types";

// the translated library: the same look as the English pages (library.tsx), with a header and footer in that language

const LANGS: [string, string, string][] = [
  ["/fr", "fr", "Français"],
  ["/es", "es", "Español"],
  ["/pt", "pt", "Português"],
  ["/ar", "ar", "العربية"],
  ["/guides", "en", "English"],
];

export function LocalShell({ lang, crumbs, english, children }: { lang: Lang; crumbs: [string, string][]; english?: string; children: ReactNode }) {
  const t = L[lang];
  const logo = (
    <Link className="logo" href={t.home}>
      <Mark className="mark" />
      Ivyward
    </Link>
  );
  return (
    <div lang={lang} dir={lang === "ar" ? "rtl" : "ltr"} className="site page local">
      {/* the root layout is English; correct the document language for screen readers and translation prompts */}
      <script dangerouslySetInnerHTML={{ __html: `document.documentElement.lang=${JSON.stringify(lang)}` }} />
      <BreadcrumbJsonLd items={[["Ivyward", "/"], ...crumbs]} />
      <HeaderBar>
        <div className="wrap">
          {logo}
          <nav className="nav" aria-label={t.library}>
            <Link href={t.home}>{t.library}</Link>
            <Link href={`${t.home}#pays`}>{t.countries}</Link>
          </nav>
          <Link className="signin" href={english ?? "/"} hrefLang="en">
            {t.english}
          </Link>
          <Link className="btn" href={SIGNUP}>
            {t.start}
          </Link>
        </div>
      </HeaderBar>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <footer className="foot">
        <div className="wrap">
          <div className="brand">
            <div>
              {logo}
              <p>{t.footer}</p>
            </div>
          </div>
          <div className="last">
            <span className="langs">
              {LANGS.map(([href, code, label]) => (
                <Link key={href} href={href} hrefLang={code} lang={code}>
                  {label}
                </Link>
              ))}
            </span>
            <Link href="/privacy" lang="en">
              Privacy
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export const LocalAnswer = ({ children }: { children: ReactNode }) => <ShortAnswer>{children}</ShortAnswer>;

export function LocalCta({ lang, title, body, photo = "walk" }: { lang: Lang; title?: string; body?: string; photo?: string }) {
  const t = L[lang];
  return <Closing tone="ox" photo={photo} at="60% 30%" title={title ?? t.ctaTitle} text={body ?? t.ctaBody} cta={t.start} whatsapp={false} />;
}

export const LocalFaq = ({ lang, items }: { lang: Lang; items: [string, string][] }) => <Faq items={items} title={L[lang].faq} />;

export const LocalSources = ({ lang, items }: { lang: Lang; items: [string, string][] }) => <Sources items={items} title={L[lang].sources} note={L[lang].sourcesNote} />;

export const LocalRelated = ({ lang, items }: { lang: Lang; items: { href: string; title: string }[] }) => <Related items={items} title={L[lang].readNext} />;
