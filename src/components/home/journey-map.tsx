"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Check, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import type { JourneyMap as JM, MapItem, Stage, StageId, Tone } from "@/lib/journey-map";
import { PLACES, roadAt, type Thing as Picture } from "@/lib/look-art";
import { ButtonLink } from "@/components/ui/button";
import { chipClass, Tag } from "@/components/ui/chip";
import { h2Class } from "@/components/ui/page";
import { softClass, SoftList, SoftRow, ThingPic } from "@/components/ui/soft";
import { UploadButtons } from "@/components/docs/upload-button";

// the map of the whole journey (lib/journey-map): ten stops from the profile to the first day. a computer shows the road
// from above, with a name at each stop, and a phone the stretch they're on with the stops in a row. each stop opens to
// the applicant's own things there: the schools waiting on a decision, the admissions, the visa steps. home shows the
// stretch they're on (components/home/parts Road) and opens this page (app/(app)/journey)

// where each stop is on the picture, in hundredths of its width and height. the road starts at the bottom
const SPOT: Record<StageId, [number, number]> = {
  profile: [38, 97.6],
  shortlist: [25, 92.4],
  apply: [75, 80.6],
  submitted: [25, 67.2],
  admitted: [75, 53],
  funding: [52, 44.4],
  visa: [25, 40.6],
  fees: [44, 31.6],
  travel: [75, 26.8],
  arrival: [27, 15],
};
const THING: Record<StageId, Picture> = { profile: "idcard", shortlist: "magnifier", apply: "pen", submitted: "postbox", admitted: "envelope", funding: "coins", visa: "passport", fees: "card", travel: "plane", arrival: "backpack" };
const TONE: Record<Tone, "signal" | "go" | "plain"> = { signal: "signal", go: "go", plain: "plain", muted: "plain" };
const SHOWN = 6;

export function JourneyMap({ map, userId }: { map: JM; userId: string }) {
  const stages = map.stages;
  const [open, setOpen] = useState<StageId>(map.current?.id ?? "arrival");
  const [all, setAll] = useState(false);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const router = useRouter();
  const road = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLDivElement>(null);

  // bring their own stop into view: the road scrolls, not the page
  useEffect(() => {
    const spot = SPOT[map.current?.id ?? "arrival"];
    if (road.current) road.current.scrollTop = (spot[1] / 100) * road.current.scrollHeight - road.current.clientHeight * 0.55;
    const here = row.current?.querySelector<HTMLElement>("[data-here]");
    if (row.current && here) row.current.scrollLeft = here.offsetLeft - 20;
  }, [map.current?.id]);

  const stage = stages.find((s) => s.id === open) ?? stages[0];
  const n = stages.indexOf(stage);
  const dest = map.destination;
  const items = all ? stage.items : stage.items.slice(0, SHOWN);
  const at = roadAt(map.current?.id ?? null);
  // what comes after: the next stop, or a few of them when there's nothing at this one yet
  const after = stages.slice(n + 1, n + (stage.steps || stage.items.length ? 2 : 6));

  async function tick(s: Stage, step: string, done: boolean) {
    if (!dest) return;
    const key = `${s.id}.${step}`;
    setTicks((t) => ({ ...t, [key]: done }));
    const res = await fetch("/api/journey", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ applicationId: dest.id, stage: s.id, step, done }) });
    if (!res.ok) {
      setTicks((t) => ({ ...t, [key]: !done }));
      toast.error("Couldn't save that");
    } else router.refresh();
  }

  const pick = (id: StageId) => {
    setOpen(id);
    setAll(false);
  };

  const name = (s: Stage) => `${s.label}: ${s.state === "done" ? "done" : s.state === "current" ? "you are here" : "ahead"}${s.attention ? `, ${s.attention} for you` : ""}`;

  return (
    <section id="journey" aria-label="The whole road" className="lg:grid lg:grid-cols-[430px_minmax(0,1fr)] lg:gap-x-12">
      {/* a computer: the road from above */}
      <div className="relative hidden lg:block">
        <div ref={road} className="h-[min(760px,calc(100dvh-120px))] overflow-y-auto overscroll-contain rounded-[32px] [scrollbar-width:none] lg:sticky lg:top-[92px] [&::-webkit-scrollbar]:hidden">
          <div className="relative">
            <img src={PLACES.journey} alt="" width={860} height={3186} className="block h-auto w-full select-none" />
            <ol>
              {stages.map((s) => {
                const [x, y] = SPOT[s.id], viewing = s.id === open;
                return (
                  <li key={s.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
                    <button
                      type="button"
                      onClick={() => pick(s.id)}
                      aria-pressed={viewing}
                      aria-label={name(s)}
                      className={`flex min-h-10 items-center gap-2 whitespace-nowrap rounded-full pl-3 pr-4 text-[15.5px] font-[650] shadow-[0_6px_18px_rgb(20_10_40/0.28)] transition-transform hover:scale-[1.04] ${viewing ? "bg-[#14111c] text-white" : "bg-white text-[#14111c]"}`}
                    >
                      <Dot s={s} />
                      {s.label}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>

      {/* a phone: the stretch they're on, and the stops in a row */}
      <div className="lg:hidden">
        <div className="relative h-[178px] overflow-hidden rounded-[26px] bg-[#2a2966] md:h-[260px]">
          <img src={at.picture} alt="" className="size-full object-cover" />
          <span className={`absolute bottom-3 inline-flex min-h-10 items-center rounded-full bg-white px-4 text-[15.5px] font-semibold text-[#14111c] ${at.side === "left" ? "left-3" : "right-3"}`}>{at.at}</span>
        </div>
        <div ref={row} className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
          {stages.map((s) => (
            <button key={s.id} type="button" data-here={s.state === "current" ? "" : undefined} aria-pressed={s.id === open} aria-label={name(s)} onClick={() => pick(s.id)} className={chipClass(s.id === open)}>
              <Dot s={s} />
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* the open stop: their own things there */}
      <div className="mt-7 min-w-0 lg:mt-2">
        <p className="text-[16px] text-muted">
          Stop {n + 1} of {stages.length}
          {stage.state === "done" ? ", done" : stage.state === "current" ? ", you're here" : ""}
        </p>
        <h2 className="mt-1 max-w-[20ch] font-serif text-[32px] leading-[1.05] lg:text-[46px]">{stage.title}</h2>
        <p className="mt-2.5 max-w-[58ch] text-[17px] leading-[1.45] text-muted">{stage.summary}</p>
        {((stage.href && stage.cta) || (stage.id === "admitted" && !dest)) && (
          <div className="mt-5 flex flex-wrap items-center gap-2">
            {stage.href && stage.cta && (
              <ButtonLink href={stage.href} size="lg" variant={stage.state === "current" || stage.attention ? "primary" : "secondary"}>
                {stage.cta}
              </ButtonLink>
            )}
            {stage.id === "admitted" && !dest && <UploadButtons userId={userId} kind="admission_letter" label="Add an admission letter" done="Added. Your agents are reading your letter." />}
          </div>
        )}
        <div className="mt-7">
          {stage.steps ? (
            <Steps stage={stage} dest={!!dest} ticks={ticks} onTick={tick} />
          ) : stage.items.length ? (
            <>
              <SoftList>
                {items.map((it) => (
                  <Thing key={it.id} it={it} />
                ))}
              </SoftList>
              {stage.items.length > SHOWN && (
                <button type="button" onClick={() => setAll(!all)} className="mt-2 inline-flex min-h-11 items-center text-[15.5px] font-semibold hover:underline">
                  {all ? "Show fewer" : `Show all ${stage.items.length}`}
                </button>
              )}
            </>
          ) : null}
          {after.length > 0 && (
            <div className={stage.steps || stage.items.length ? "mt-9" : ""}>
              <h3 className={h2Class}>{after.length > 1 ? "What comes after" : "The next stop"}</h3>
              <ul className={`${softClass} mt-2 px-4 md:px-5`}>
                {after.map((s, i) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => pick(s.id)} className="group flex w-full items-stretch gap-3.5 text-left">
                      <span className="flex items-center">
                        <ThingPic thing={THING[s.id]} />
                      </span>
                      <span className={`flex min-h-[68px] min-w-0 flex-1 items-center gap-3 py-3 ${i ? "border-t border-soft-line" : ""}`}>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[16.5px] font-semibold leading-[1.25] underline-offset-4 group-hover:underline">{s.label}</span>
                          <span className="mt-0.5 block text-[15px] leading-[1.35] text-muted">{s.summary}</span>
                        </span>
                        <ChevronRight className="size-[18px] shrink-0 text-muted" aria-hidden />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// done, where they are, or still ahead
function Dot({ s }: { s: Stage }) {
  if (s.state === "done")
    return (
      <span aria-hidden className="grid size-5 shrink-0 place-items-center rounded-full bg-[#047857] text-white">
        <Check className="size-3" strokeWidth={3.4} />
      </span>
    );
  return <span aria-hidden className={`size-3 shrink-0 rounded-full ${s.state === "current" ? "bg-[#d8456f] shadow-[0_0_0_4px_rgb(216_69_111/0.28)]" : s.attention ? "bg-[#b93c0a]" : "border-2 border-current opacity-40"}`} />;
}

const Thing = ({ it }: { it: MapItem }) => <SoftRow href={it.href} title={it.title} detail={it.sub} side={it.tone === "muted" ? <span className="text-[15px] text-muted">{it.status}</span> : <Tag tone={TONE[it.tone]}>{it.status}</Tag>} />;

function Steps({ stage, dest, ticks, onTick }: { stage: Stage; dest: boolean; ticks: Record<string, boolean>; onTick: (s: Stage, step: string, done: boolean) => void }) {
  return (
    <>
      <ul className={`${softClass} px-4 md:px-5`}>
        {stage.steps!.map((st, n) => {
          const done = ticks[`${stage.id}.${st.id}`] ?? st.done;
          const locked = !dest || st.auto;
          return (
            <li key={st.id} className={`flex min-h-[62px] items-center gap-3.5 py-3 ${n ? "border-t border-soft-line" : ""}`}>
              <button
                type="button"
                role="checkbox"
                aria-checked={done}
                aria-label={st.label}
                disabled={locked}
                onClick={() => onTick(stage, st.id, !done)}
                className={`grid size-7 shrink-0 place-items-center rounded-full transition-colors ${done ? "bg-go text-white dark:text-neutral-950" : "border-2 border-muted/45 bg-[var(--quiet)]"} ${locked ? "cursor-default opacity-60" : "hover:border-go"}`}
              >
                {done && <Check className="size-4" strokeWidth={3} aria-hidden />}
              </button>
              <span className={`min-w-0 flex-1 text-[16.5px] leading-[1.35] ${done || !dest ? "text-muted" : "font-medium"}`}>
                {st.label}
                {st.auto && <span className="block text-[15px] text-go">Your agents do this</span>}
              </span>
              {st.href && (
                <a href={st.href} target={st.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className="inline-flex min-h-10 shrink-0 items-center gap-1 text-[15px] font-semibold hover:underline">
                  {st.href.startsWith("http") ? "Official page" : "Open"}
                  <ArrowUpRight className="size-4" aria-hidden />
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[15.5px] text-muted">{dest ? "Not sure about a step? Ask Ivyward: it reads the official pages." : "These open once a school's yes is confirmed."}</p>
    </>
  );
}
