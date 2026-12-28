import Link from "next/link";
import type { ReactNode } from "react";
import { Mark } from "@/components/wordmark";
import { whatsappStartUrl } from "@/components/landing/whatsapp-start";

// small pieces every page of the public site shares. the look is app/site.css, under the .site class

export const SIGNUP = "/login?mode=signup";

export const SiteMark = () => <Mark className="mark" />;

// a real screen of the iPhone app inside the phone's frame. at most one on a page (founder, 27 dec 2026)
export function IPhone({ screen, alt }: { screen: string; alt: string }) {
  return (
    <figure className="iphone">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="scr" src={`/site/app/${screen}.webp`} alt={alt} width={640} height={1385} loading="lazy" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="frm" src="/site/art/iphone.svg" alt="" width={860} height={1772} loading="lazy" />
    </figure>
  );
}

export function Pic({ src, alt = "", at, eager, className }: { src: string; alt?: string; at?: string; eager?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/site/${src}.webp`} alt={alt} className={className} style={at ? { objectPosition: at } : undefined} {...(eager ? { fetchPriority: "high" as const } : { loading: "lazy" as const })} />
  );
}

export function WhatsAppLink({ invite, className, children }: { invite?: string | null; className: string; children: ReactNode }) {
  return (
    <a className={className} href={whatsappStartUrl(invite)} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

// questions and answers in two columns; each opens on its own and all of them are in the page for search engines
export function Answers({ list }: { list: [string, string][] }) {
  const half = Math.ceil(list.length / 2);
  return (
    <div className="qs">
      {[list.slice(0, half), list.slice(half)].map((col, i) => (
        <div key={i}>
          {col.map(([q, a]) => (
            <details key={q} className="q">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      ))}
    </div>
  );
}

// the band that closes an inner page: one line, one action, one photo
export function Closing({ tone, photo, at, title, text, cta = "Start free", href = SIGNUP, whatsapp = true }: { tone: "" | "ox" | "sky" | "blush"; photo: string; at: string; title: string; text: string; cta?: string; href?: string; whatsapp?: boolean }) {
  const light = tone === "sky" || tone === "blush";
  return (
    <section className={`end ${tone}`}>
      <div className="wrap">
        <div className="t">
          <h2>{title}</h2>
          <p className="lead" style={{ color: "inherit" }}>
            {text}
          </p>
          <div className="act">
            {href.startsWith("http") ? (
              <a className={`btn${light ? "" : " white"}`} href={href} target="_blank" rel="noopener">
                {cta}
              </a>
            ) : (
              <Link className={`btn${light ? "" : " white"}`} href={href}>
                {cta}
              </Link>
            )}
            {whatsapp ? <WhatsAppLink className="btn line">Start on WhatsApp</WhatsAppLink> : null}
          </div>
        </div>
        <Pic src={`img/${photo}`} at={at} />
      </div>
    </section>
  );
}
