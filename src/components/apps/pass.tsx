import Link from "next/link";
import type { Pass } from "@/lib/app/applications";
import { ART, cutOf } from "@/lib/look-art";
import { longDay, type Card } from "@/lib/home-screen";

// an application in the list. a computer draws it as a school's card (components/home/card), a phone as a pass in the
// school's colour, as the apps do

const WITH: Record<Pass["who"], string> = { you: "Your turn", agents: "With your agents", school: "With the school", done: "Decided" };
const left = (days: number | null) => (days === null ? null : days < 0 ? "Date passed" : days === 0 ? "Closes today" : days === 1 ? "1 day" : `${days} days`);

export const passCard = (p: Pass): Card => ({
  key: p.id,
  href: `/applications/${p.id}`,
  school: p.award ? { ...p.school, short: p.programme } : p.school,
  programme: p.award ? p.school.name : p.programme,
  badge: { text: p.tilt === "won" ? "They said yes" : WITH[p.who], you: p.who === "you" },
  corner: p.days === null ? null : { text: left(p.days)!, hot: p.days <= 7 },
  now: p.line,
  ...(p.who === "done" || p.tilt ? {} : { steps: p.steps }),
});

export function PhonePass({ pass: p }: { pass: Pass }) {
  const art = ART[p.school.look], you = p.who === "you";
  const when = p.days !== null && p.deadline ? (p.days < 0 ? "Its date has passed" : p.days === 0 ? "Closes today" : `Closes ${longDay(p.deadline)}`) : p.sentAt ? `Sent ${longDay(p.sentAt.slice(0, 10))}` : null;
  return (
    <Link
      href={`/applications/${p.id}`}
      style={{ ["--sky" as string]: art.sky }}
      className={`relative isolate flex min-h-[108px] flex-col justify-center overflow-hidden rounded-[24px] bg-[var(--sky)] px-[18px] py-4 ${art.light ? "text-[#14111c]" : "text-white"}`}
    >
      <img src={cutOf(p.school.look)} alt="" loading="lazy" decoding="async" className="pointer-events-none absolute -bottom-2 right-2.5 -z-10 h-[calc(100%-14px)] max-h-[132px] w-auto max-w-[40%] object-contain object-right-bottom" />
      <span className="block max-w-[66%]">
        <span className="line-clamp-2 font-serif text-[24px] leading-[1.06] [overflow-wrap:anywhere]">{p.award ? p.programme : p.school.short}</span>
        <span className="mt-1 block text-[15.5px] font-medium leading-[1.3]">{p.line}</span>
        {when && <span className={`mt-0.5 block text-[14.5px] leading-[1.3] ${art.light ? "opacity-85" : "text-white/90"}`}>{when}</span>}
      </span>
      {you && p.action && <span className="mt-3 inline-flex min-h-10 items-center self-start rounded-full bg-white px-[18px] text-[15.5px] font-[650] text-[#14111c]">{p.action.label}</span>}
    </Link>
  );
}
