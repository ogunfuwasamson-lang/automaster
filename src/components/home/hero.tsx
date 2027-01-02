import Link from "next/link";
import { pictureOf, thingOf } from "@/lib/look-art";
import type { Hero as H, Pass as P } from "@/lib/home-screen";
import { Answer, StartButton, WakeButton } from "@/components/home/act";

// the top of the home page: one thing, in the school's own colour. on a phone it runs to the edges and the site's header
// lies over it (app/(app)/shell); on a computer it's a card, with the landmark fading in on the right so the words stay
// on plain colour
const button = "inline-flex min-h-[50px] items-center rounded-full bg-white px-[22px] text-[17px] font-[650] text-[#14111c] transition-[transform,opacity] hover:opacity-90 active:scale-[0.98] focus-visible:outline-white lg:min-h-[52px] lg:px-[26px] lg:text-[18px]";

export function HomeHero({ hero, className = "" }: { hero: H; className?: string }) {
  const p = pictureOf(hero.backdrop);
  const scene = "scene" in hero.backdrop ? hero.backdrop.scene : null;
  const n = hero.title.length;
  const size = n <= 24 ? "text-[38px] lg:text-[56px]" : n <= 44 ? "text-[34px] lg:text-[46px]" : "text-[29px] leading-[1.08] lg:text-[38px]";
  const night = scene === "asleep" || scene === "house";
  const tall = scene === "city" ? "min-h-[500px]" : scene ? "min-h-[452px]" : "min-h-[462px]";
  // a second way that takes a line of its own needs the landmark to stand lower
  const room = hero.also && hero.also.label.length > 16 ? "pb-[222px]" : "pb-[178px]";
  return (
    <section
      data-sky={p.light ? "light" : "dark"}
      style={{ ["--sky" as string]: p.sky }}
      aria-labelledby="home-title"
      className={`relative isolate overflow-hidden bg-[var(--sky)] px-5 ${room} pt-[72px] md:min-h-[380px] md:rounded-[32px] md:px-10 md:py-9 lg:min-h-[404px] ${tall} ${p.light ? "text-[#14111c]" : "text-white"} ${className}`}
    >
      <picture>
        <source media="(min-width: 560px) and (max-width: 1023px)" srcSet={p.wide} />
        <img
          src={p.tall}
          alt=""
          fetchPriority="high"
          className={`pointer-events-none absolute left-0 -z-10 h-auto w-full select-none ${night ? "-bottom-[88px] lg:-bottom-[70px]" : scene === "gate" ? "-bottom-16 lg:-bottom-12" : scene === "city" ? "-bottom-7 lg:-bottom-[60px]" : "-bottom-7 lg:-bottom-5"} min-[560px]:bottom-0 min-[560px]:left-auto min-[560px]:-right-3 min-[560px]:h-full min-[560px]:w-[67%] min-[560px]:object-cover min-[560px]:object-right-bottom min-[560px]:[mask-image:linear-gradient(90deg,transparent,rgb(0_0_0/0.06)_10%,rgb(0_0_0/0.28)_22%,rgb(0_0_0/0.62)_34%,rgb(0_0_0/0.9)_46%,#000_56%)] lg:right-0 lg:h-auto ${scene ? "lg:w-[60%]" : "lg:w-[66%]"}`}
        />
      </picture>
      {/* on a phone the landmark stands under the words: they keep plain sky behind them */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,transparent_150px,color-mix(in_srgb,var(--sky)_88%,transparent)_300px)] min-[560px]:hidden" />

      <div className={`flex flex-wrap justify-between gap-6 ${hero.pass ? "md:min-h-[320px]" : ""}`}>
        <div className="relative max-w-[640px] md:flex-[1_1_320px]">
          <p className="text-[16px] font-semibold lg:text-[17px]">{hero.hello}</p>
          {hero.big ? (
            <h1 id="home-title" className="mt-1 !font-sans !font-normal">
              <span className="block text-[104px] font-[650] leading-[0.95] tracking-[-0.05em] tabular lg:text-[148px]">{hero.big.n}</span>
              <span className="mt-1.5 block text-[19px] font-semibold leading-tight tracking-normal lg:mt-2 lg:text-[22px]">{hero.big.label}</span>
            </h1>
          ) : (
            <h1 id="home-title" className={`mt-2 max-w-[330px] leading-[1.02] min-[560px]:max-w-[56vw] md:max-w-[52vw] lg:mt-2.5 lg:max-w-[450px] lg:leading-none ${size}`}>
              {/* two short sentences are two lines */}
              {hero.title.split(/(?<=[.!?]) /).map((x, k) => (
                <span key={k} className="block text-balance">
                  {x}{" "}
                </span>
              ))}
            </h1>
          )}
          {hero.lines.length > 0 && (
            <div className="mt-2.5 max-w-[320px] space-y-0.5 text-pretty text-[16px] leading-[1.38] min-[560px]:max-w-[400px] lg:mt-3.5 lg:max-w-[340px] xl:max-w-[400px] lg:text-[18px] lg:leading-[1.4]">
              {hero.lines.map((l) => (
                <p key={l}>{l}</p>
              ))}
            </div>
          )}
          {(hero.act || hero.also) && (
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 lg:mt-[18px]">
              {hero.act?.do === "go" ? (
                <Link href={hero.act.href} className={button}>
                  {hero.act.label}
                </Link>
              ) : hero.act?.do === "start" ? (
                <StartButton applicationId={hero.act.applicationId} label={hero.act.label} className={button} />
              ) : hero.act?.do === "wake" ? (
                <WakeButton label={hero.act.label} className={button} />
              ) : hero.act?.do === "answer" ? (
                <Answer decision={hero.act.decision} on="sky" />
              ) : null}
              {hero.also && (
                <Link href={hero.also.href} className="inline-flex min-h-11 items-center text-[15px] font-semibold underline decoration-current/50 underline-offset-4 hover:decoration-current lg:text-[16px]">
                  {hero.also.label}
                </Link>
              )}
            </div>
          )}
        </div>
        {hero.pass && <Pass pass={hero.pass} className="hidden flex-[0_1_430px] self-end md:block" />}
      </div>
    </section>
  );
}

// where they're going, as a boarding pass
export function Pass({ pass, className = "" }: { pass: P; className?: string }) {
  const end = (code: string, city: string, right = false) => (
    <span className={`min-w-0 ${right ? "text-right" : ""}`}>
      <span className="block text-[30px] font-bold leading-none tracking-[-0.02em] lg:text-[38px]">{code}</span>
      <span className="block truncate text-[14px] text-[#5e5b6b] lg:text-[15px]">{city}</span>
    </span>
  );
  return (
    <Link href="/move" aria-label={`${pass.from ? `From ${pass.from.city} to` : "To"} ${pass.to.city}. Open your plan`} className={`block rounded-[22px] bg-white px-[18px] py-4 text-[#14111c] shadow-[0_14px_34px_#1a184a26,0_0_0_1px_#1a184a0f] transition-transform hover:-translate-y-0.5 lg:rounded-3xl lg:px-6 lg:py-5 ${className}`}>
      <span className="flex items-center justify-between gap-3">
        {pass.from ? end(pass.from.code, pass.from.city) : <span />}
        <img src={thingOf("plane")} alt="" className="h-auto w-[92px] lg:w-[118px]" />
        {end(pass.to.code, pass.to.city, true)}
      </span>
      {pass.dates.length > 0 && (
        <span className="mt-3.5 flex justify-between gap-2 border-t-2 border-dashed border-[#e2e0ea] pt-3">
          {pass.dates.map(([k, v]) => (
            <span key={k}>
              <span className="block text-[14px] text-[#5e5b6b]">{k}</span>
              <span className="block text-[16px] font-[650] lg:text-[17px]">{v}</span>
            </span>
          ))}
        </span>
      )}
    </Link>
  );
}
