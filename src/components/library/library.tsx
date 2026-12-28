import Link from "next/link";
import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { BreadcrumbJsonLd } from "@/components/seo/json-ld";
import { Closing, Pic, SIGNUP } from "@/components/site/bits";
import { ABOUT_IVYWARD } from "@/lib/site";

// the frame of every page in the public library: a coloured band with the title, the text beside a helper card, "Read
// next", and a closing band with a photo. the look is app/site.css. pages stay static so they load fast and every
// crawler sees the full text.

export type Tone = "" | "sky" | "blush" | "mist" | "ox" | "wine";
export type Crumb = [string, string];

export function LibraryShell({ crumbs, children }: { crumbs: Crumb[]; children: ReactNode }) {
  return (
    <div className="site page">
      <BreadcrumbJsonLd items={[["Ivyward", "/"], ...crumbs]} />
      <SiteHeader signedIn={false} light />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

// the way back up, above the title
export function Trail({ items, home = "Ivyward", label = "Breadcrumb" }: { items: Crumb[]; home?: string | null; label?: string }) {
  return (
    <nav aria-label={label} className="trail">
      <ol>
        {home ? (
          <li>
            <Link href="/">{home}</Link>
          </li>
        ) : null}
        {items.map(([name, href], i) => (
          <li key={`${i}-${href}`}>
            <Link href={href}>{name}</Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

// the top of a page. with a photo the title sits beside an arch; with an illustration, beside that; or alone
export function Band({ tone = "", trail, home, title, meta, tags, photo, at, art, beside, actions, children }: { tone?: Tone; trail?: Crumb[]; home?: string | null; title: ReactNode; meta?: ReactNode; tags?: ReactNode; photo?: string | null; at?: string; art?: string; beside?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  const words = (
    <>
      {trail?.length ? <Trail items={trail} home={home} /> : null}
      {tags ? <p className="tags">{tags}</p> : null}
      <h1>{title}</h1>
      {children ? <div className="lead">{children}</div> : null}
      {actions ? <div className="act">{actions}</div> : null}
      {meta ? <div className="meta">{meta}</div> : null}
    </>
  );
  if (photo)
    return (
      <section className={`gate ${tone}`}>
        <div className="wrap">
          <div className="txt">{words}</div>
          <div className="arch">
            <Pic src={`img/${photo}`} at={at ?? "60% 40%"} eager />
          </div>
        </div>
      </section>
    );
  return (
    <section className={`plain band ${tone === "wine" ? "dark" : tone}`}>
      <div className={`wrap${beside ? " beside" : art ? " withobj" : ""}`}>
        <div>{words}</div>
        {beside}
        {art && !beside ? <Pic src={`art/${art}`} eager /> : null}
      </div>
    </section>
  );
}

// the text of a page, at a width that's easy to read, with a helper card beside it when there is one. `wide`: lists
// and tables that need the room
export function Body({ aside, wide, children }: { aside?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section className="sec body">
      <div className={`wrap${aside ? " side" : ""}`}>
        <div className={`text${wide ? " wide" : ""}`}>{children}</div>
        {aside ? <aside>{aside}</aside> : null}
      </div>
    </section>
  );
}

// the helper card: what Ivyward would do here, one button, and the page's small facts
export function Helper({ title, points, text, label = "Start free", href = SIGNUP, facts, children }: { title: string; points?: string[]; text?: string; label?: string; href?: string; facts?: [string, ReactNode][]; children?: ReactNode }) {
  return (
    <>
      <h3>{title}</h3>
      {text ? <p>{text}</p> : null}
      {points ? (
        <ul className="points">
          {points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
      <Link className="btn" href={href}>
        {label}
      </Link>
      {facts?.length ? (
        <dl>
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {children}
    </>
  );
}

export function ShortAnswer({ children }: { children: ReactNode }) {
  return (
    <div className="answer" role="note" aria-label="The short answer">
      {children}
    </div>
  );
}

// one line saying who wrote the page and what Ivyward is, so a reader (or an AI assistant quoting the page) can name
// the source. AI tools cited dozens of Ivyward pages without naming Ivyward (Semrush, 12 dec 2026)
export function AboutIvyward() {
  return (
    <p className="small">
      From the <Link href="/about">Ivyward</Link> team. {ABOUT_IVYWARD}
    </p>
  );
}

// the band that closes a page, in the page's own words
export function Cta({ title, body, href, label, photo = "walk", at = "60% 30%", tone = "ox" }: { title: string; body: string; href?: string; label?: string; photo?: string; at?: string; tone?: "" | "ox" | "sky" | "blush" }) {
  return <Closing tone={tone} photo={photo} at={at} title={title} text={body} href={href} cta={label} />;
}

export function Faq({ items, title = "Questions people ask" }: { items: [string, string][]; title?: string }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="faq-h" className="faqs">
      <h2 id="faq-h">{title}</h2>
      {items.map(([q, a]) => (
        <div key={q}>
          <h3>{q}</h3>
          <p>{a}</p>
        </div>
      ))}
    </section>
  );
}

export function Sources({ items, title = "Where this comes from", note = "Deadlines, amounts and rules change. Always confirm on the official page before you apply." }: { items: [string, string][]; title?: string; note?: string }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="src-h" className="prose">
      <h2 id="src-h">{title}</h2>
      <ul>
        {items.map(([t, u]) => (
          <li key={u}>
            <a href={u} target="_blank" rel="noopener">
              {t}
            </a>
          </li>
        ))}
      </ul>
      <p className="small">{note}</p>
    </section>
  );
}

export function Related({ items, title = "Read next" }: { items: { href: string; title: string; kind?: string }[]; title?: string }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="rel-h" className="mist sec">
      <div className="wrap">
        <h2 id="rel-h">{title}</h2>
        <div className="reads">
          {items.map((r) => (
            <Link key={r.href} href={r.href}>
              <h3>{r.title}</h3>
              {r.kind ? <span className="small">{r.kind}</span> : null}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

// an index of links in columns, with a hairline under each: countries, regions, schools, months. `small`: longer lists,
// in the text face
export function LinkList({ items, small }: { items: { href: string; label: ReactNode; note?: ReactNode }[]; small?: boolean }) {
  if (!items.length) return null;
  return (
    <ul className={`links${small ? " tight" : ""}`}>
      {items.map((x) => (
        <li key={x.href}>
          <Link href={x.href}>
            <span>{x.label}</span>
            {x.note != null && x.note !== "" ? <small>{x.note}</small> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function longDate(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
