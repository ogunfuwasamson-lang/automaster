import { PLACES, pictureOf } from "@/lib/look-art";

// who they are, as the badge that hangs at the top of their profile (the phone apps' own drawing). the words are set in
// shares of its width, so it's the same badge at any size. done: how much of the profile is filled in, of 100
export function Badge({ name, initials, role, aim, done, className = "" }: { name: string; initials: string; role: string | null; aim: string | null; done: number; className?: string }) {
  const r = 46, all = 2 * Math.PI * r;
  return (
    <section data-sky="light" aria-label="Your badge" className={`@container relative aspect-[900/1108] w-full overflow-hidden bg-[#f6d7d3] text-[#14111c] md:rounded-[32px] ${className}`}>
      <img src={PLACES.badge} alt="" fetchPriority="high" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-x-[21.5%] bottom-[8%] top-[36.5%] flex flex-col items-center text-center">
        <span className="relative block h-[34%] w-full overflow-hidden rounded-[3.4cqw] bg-[#7daae2]">
          <img src={pictureOf({ scene: "gate" }).wide} alt="" className="absolute inset-0 size-full object-cover object-bottom" />
        </span>
        <span className="relative z-10 -mt-[11.5cqw] grid size-[23cqw] shrink-0 place-items-center rounded-full bg-[#f8ece5]" role="img" aria-label={`${done}% of your profile is filled in`}>
          <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r={r} fill="none" stroke="#9b2c4e" strokeOpacity="0.16" strokeWidth="5" />
            <circle cx="50" cy="50" r={r} fill="none" stroke="#9b2c4e" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(all * done) / 100} ${all}`} />
          </svg>
          <span className="text-[7.4cqw] font-[700] tracking-[-0.02em] text-[#9b2c4e]">{initials || "?"}</span>
        </span>
        <h1 className={`mt-[2.4cqw] line-clamp-2 leading-[1.06] ${name.length > 20 ? "text-[6.2cqw]" : "text-[7.6cqw]"}`}>{name}</h1>
        {role && <p className="mt-[1.6cqw] line-clamp-2 text-[max(14px,3.7cqw)] leading-[1.3] text-[#5e5b6b]">{role}</p>}
        {aim && <p className="mt-[1.6cqw] line-clamp-1 text-[max(14px,3.8cqw)] font-semibold leading-[1.3]">{aim}</p>}
      </div>
    </section>
  );
}
