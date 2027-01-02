import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { bigOf, pictureOf, type Backdrop, type Thing } from "@/lib/look-art";

// the top of a page about one school, a scholarship, the new city or their credits: its colour and its picture, its name,
// and on white the one thing to know now. on a phone it runs to the edges, the site's header lies over it
// (app/(app)/shell) and the white part carries on into the page; on a computer it's one card with the picture on the right

export type Sky = Backdrop | { colour: string; light?: boolean; thing: Thing };
export const GOLD: Sky = { colour: "#ffd483", light: true, thing: "medal" };

export const skyPill = "inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--pill)] px-4 text-[15px] font-semibold transition-colors hover:bg-[var(--pill-on)] focus-visible:outline-current";

type BackTo = { label: string; href?: string; onClick?: () => void; className?: string };

// low: a shorter one, for a page that's mostly to read. plain: beside something else on a computer, not the page's own
// top. spoken: the title is a number, drawn very large, and this is how it's read out
export function Band({ sky, back, tools, over, title, under, children, low = false, plain = false, spoken, className = "" }: { sky: Sky; back?: BackTo; tools?: ReactNode; over?: ReactNode; title: string; under?: ReactNode; children?: ReactNode; low?: boolean; plain?: boolean; spoken?: string; className?: string }) {
  const thing = "thing" in sky ? sky.thing : null;
  const p = "thing" in sky ? { sky: sky.colour, light: !!sky.light, tall: null, wide: null } : pictureOf(sky);
  const scene = "scene" in sky;
  const n = title.length;
  const size = spoken ? "-ml-1 text-[112px] !leading-[0.86] !tracking-[-0.03em] tabular lg:text-[152px]" : low ? (n <= 34 ? "text-[32px] lg:text-[40px]" : "text-[26px] lg:text-[32px]") : n <= 20 ? "text-[42px] lg:text-[62px]" : n <= 40 ? "text-[35px] lg:text-[50px]" : "text-[29px] lg:text-[40px]";
  const backClass = `${skyPill} !pl-2.5 ${back?.className ?? ""}`;
  return (
    <section
      data-sky={plain ? undefined : p.light ? "light" : "dark"}
      style={{ "--sky": p.sky, "--pill": p.light ? "rgb(255 255 255 / 0.55)" : "rgb(255 255 255 / 0.18)", "--pill-on": p.light ? "rgb(255 255 255 / 0.8)" : "rgb(255 255 255 / 0.3)" } as CSSProperties}
      className={`relative isolate flex flex-col overflow-hidden bg-[var(--sky)] px-5 pt-[66px] md:rounded-[32px] md:px-10 md:pt-7 ${low ? "md:pb-7 lg:min-h-[236px]" : "md:min-h-[340px] md:pb-9 lg:min-h-[420px]"} ${plain || low ? "" : "md:-mt-6"} ${p.light ? "text-[#14111c]" : "text-white"} ${className}`}
    >
      {(back || tools) && (
        <div className="flex min-h-11 items-center justify-between gap-3">
          {!back ? (
            <span />
          ) : back.href ? (
            <Link href={back.href} className={backClass}>
              <ChevronLeft className="size-5" aria-hidden />
              {back.label}
            </Link>
          ) : (
            <button type="button" onClick={back.onClick} className={backClass}>
              <ChevronLeft className="size-5" aria-hidden />
              {back.label}
            </button>
          )}
          {tools ? <div className={`ml-auto flex items-center gap-2 ${plain || low ? "lg:-ml-1 lg:mr-auto" : ""}`}>{tools}</div> : null}
        </div>
      )}
      <div className={`relative mt-4 ${low ? "md:mt-2" : "md:mt-5"} ${thing ? "max-w-[62%] md:max-w-[640px]" : low ? "max-w-[640px] lg:max-w-[62%]" : "max-w-[640px]"}`}>
        {over ? <p className={`font-semibold ${low ? "text-[16px] lg:text-[17px]" : "mb-1 text-[15.5px] lg:text-[17px]"}`}>{over}</p> : null}
        <h1 aria-label={spoken} className={`leading-[1.06] [overflow-wrap:anywhere] ${size}`}>
          {title}
        </h1>
        {under ? <p className={`max-w-[440px] text-pretty ${spoken ? "mt-3 text-[20px] font-semibold leading-[1.2] lg:mt-4 lg:text-[24px]" : "mt-2 text-[16.5px] leading-[1.35] lg:text-[19px]"}`}>{under}</p> : null}
      </div>
      {/* on a phone the picture stands on the white part, however tall the words are; on a computer it fills the right */}
      <div className={`relative md:static md:mt-auto ${thing ? "mt-8" : scene ? "mt-[266px]" : low ? "mt-[150px]" : "mt-[186px]"}`}>
        {thing ? (
          <img src={bigOf(thing)} alt="" className={`pointer-events-none absolute -right-1 bottom-[calc(100%-6px)] -z-10 w-auto select-none md:bottom-auto md:right-14 md:top-1/2 md:-translate-y-1/2 ${low ? "h-[120px] md:h-[150px] lg:right-12 lg:h-[170px]" : "h-[158px] md:h-[240px] lg:right-24 lg:h-[310px]"}`} />
        ) : (
          <picture>
            <source media="(min-width: 768px) and (max-width: 1023px)" srcSet={p.wide!} />
            <img
              src={p.tall!}
              alt=""
              fetchPriority={plain ? undefined : "high"}
              className={`pointer-events-none absolute -left-5 bottom-[calc(100%-30px)] -z-10 h-auto w-[calc(100%+40px)] max-w-none select-none md:bottom-0 md:left-auto md:-right-3 md:h-full md:w-[67%] md:object-cover md:object-right-bottom md:[mask-image:linear-gradient(90deg,transparent,rgb(0_0_0/0.06)_10%,rgb(0_0_0/0.28)_22%,rgb(0_0_0/0.62)_34%,rgb(0_0_0/0.9)_46%,#000_56%)] lg:right-0 ${low ? "lg:-bottom-3 lg:h-auto lg:w-[min(56%,430px)]" : `lg:h-auto lg:w-[62%] ${scene ? "lg:-bottom-[40px]" : "lg:-bottom-5"}`}`}
            />
          </picture>
        )}
        {/* on a phone the words keep plain sky behind them (a scene's sky is plain already) */}
        {!thing && !scene && <div aria-hidden className="absolute -inset-x-5 bottom-[calc(100%+108px)] -z-10 h-[300px] bg-[linear-gradient(to_top,transparent,color-mix(in_srgb,var(--sky)_88%,transparent)_76px)] md:hidden" />}
        {children ? (
          <div className="-mx-5 rounded-t-[28px] bg-background px-5 pb-1 pt-6 text-foreground md:mx-0 md:mt-8 md:max-w-[560px] md:rounded-[26px] md:bg-surface md:p-6 lg:max-w-[600px]">{children}</div>
        ) : (
          <div aria-hidden className="-mx-5 h-7 rounded-t-[28px] bg-background md:hidden" />
        )}
      </div>
    </section>
  );
}

// what comes under a band
export const Under = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`px-5 pt-6 md:px-0 md:pt-8 ${className}`}>{children}</div>;
