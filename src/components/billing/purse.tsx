import { applicationsFor } from "@/lib/credit-prices";
import { bigOf, PLACES } from "@/lib/look-art";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

// how many credits are left, and how many applications that is, with the coins themselves. known: false when they
// couldn't be read just now: never a zero, which would say they're gone
export function Purse({ credits, known = true, held, expiring }: { credits: number; known?: boolean; held: number; expiring: { credits: number; at: string } | null }) {
  const can = applicationsFor(credits), word = credits === 1 ? "credit" : "credits";
  const lines = [expiring ? `${expiring.credits} run out on ${day(expiring.at)}` : null, held ? `${held} more are set aside for applications you've started` : null].filter((x): x is string => !!x);
  return (
    <section data-sky="dark" className="relative isolate flex flex-col overflow-hidden bg-[#8b2443] px-5 pt-[70px] text-white md:-mt-6 md:min-h-[400px] md:rounded-[32px] md:px-10 md:pb-10 md:pt-9">
      <h1 className="!font-sans text-[17px] !font-semibold !tracking-normal lg:text-[19px]">Credits</h1>
      {known ? (
        <>
          <p className="-ml-1 mt-1 font-serif text-[120px] leading-[0.86] tracking-[-0.03em] tabular lg:text-[168px]">{credits}</p>
          <p className="mt-3 max-w-[21ch] text-[21px] font-semibold leading-[1.2] lg:mt-5 lg:text-[26px]">{can ? `${word}, enough for ${can === 1 ? "one application" : `${can} applications`}` : `${word}, not quite enough for an application`}</p>
          {lines.length > 0 && <p className="mt-2.5 max-w-[34ch] text-[16px] leading-[1.4]">{lines.join(". ")}.</p>}
        </>
      ) : (
        <>
          <p className="mt-2 max-w-[14ch] font-serif text-[42px] leading-[1.04] lg:text-[56px]">We can&apos;t show them just now</p>
          <p className="mt-3 max-w-[32ch] text-[17px] leading-[1.4]">They&apos;re safe, and nothing was charged. Look again in a minute.</p>
        </>
      )}
      <img
        src={credits >= 60 ? PLACES.pile : credits >= 10 || !known ? PLACES.stacks : bigOf("coins")}
        alt=""
        className={`pointer-events-none relative -z-10 mx-auto mt-7 h-auto select-none drop-shadow-[0_16px_18px_rgb(40_4_18/0.45)] md:absolute md:bottom-11 md:right-12 md:mt-0 lg:right-16 ${credits >= 10 || !known ? "w-[calc(100%-24px)] max-w-[400px] md:w-[46%] md:max-w-[560px]" : "w-[150px] md:w-[260px]"}`}
      />
      <div aria-hidden className="-mx-5 -mt-1 h-7 rounded-t-[28px] bg-background md:hidden" />
    </section>
  );
}
