// small shared pieces of the move's screens (redesign, 4 dec 2026): the tab each track lives in, how a due date reads,
// and the dashboard's four track tiles (a status and one line each). pure, so it's tested and usable on both sides
import type { Thing } from "@/lib/look-art";
import { dayLabel, shift, type MovePlan, type Track } from "@/lib/move-plan";

export const TRACK_TAB: Record<Track, string> = { funding: "Money", visa: "Visa", travel: "Travel", settle: "Settling in" };
export const TRACK_THING: Record<Track, Thing> = { funding: "coins", visa: "passport", travel: "plane", settle: "home" };
export const TRACK_HASH: Record<Track, string> = { funding: "money", visa: "visa", travel: "travel", settle: "settle" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
// "Tue 8 Dec"
export const dueLabel = (due: string) => {
  const d = new Date(`${due.slice(0, 10)}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

export type TileStatus = "late" | "needs" | "later" | "ok";
export type Tile = { track: Track; label: string; hash: string; status: TileStatus; main: string; detail: string };

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function trackTiles(i: { plan: MovePlan; today: string; gapUsd: number | null; cheapest: string | null; homeAirport: string | null; city: string; events: number }): Tile[] {
  const p = i.plan;
  const soon = shift(i.today, 7)!;
  const of = (tr: Track) => p.tasks.filter((t) => t.track === tr);
  const status = (tr: Track): TileStatus => {
    const xs = of(tr);
    if (xs.some((t) => t.owner === "you" && t.state === "late")) return "late";
    if (xs.some((t) => t.owner === "you" && t.state === "todo" && !!t.due && t.due <= soon)) return "needs";
    if (xs.every((t) => t.state === "waiting" || t.state === "done")) return "later";
    return "ok";
  };
  const nextOf = (tr: Track) => of(tr).find((t) => t.owner === "you" && (t.state === "todo" || t.state === "late"));
  const task = (k: string) => p.tasks.find((t) => t.key === k);
  const v = p.visa;
  const applyDue = (task("visa.apply") ?? task("visa.form"))?.due ?? v.applyBy;
  const granted = task("visa.granted")?.state === "done";
  const flightDone = task("travel.flight")?.state === "done";
  const picks = p.arriveBy ? shift(p.arriveBy, -14) : null;
  const money = nextOf("funding");
  return [
    { track: "funding", label: TRACK_TAB.funding, hash: "money", status: status("funding"), main: i.gapUsd == null ? "Adding up the costs" : i.gapUsd > 0 ? `${usd(i.gapUsd)} a year to find` : "Your first year is covered", detail: money ? `Next: ${money.title}` : "Your agents look for more aid" },
    { track: "visa", label: TRACK_TAB.visa, hash: "visa", status: status("visa"), main: granted ? `${cap(v.word)} granted` : applyDue ? `Apply by ${dayLabel(applyDue)}` : "Your steps are ready", detail: granted ? "Keep it with your passport" : v.risk === "late" ? "It may come after you fly" : v.risk === "tight" ? "The timing is tight" : v.expected ? `Decision about ${dayLabel(v.expected)}` : "From the official pages" },
    { track: "travel", label: TRACK_TAB.travel, hash: "travel", status: status("travel"), main: flightDone ? "Flight booked" : i.cheapest ? `Fares from ${i.cheapest}` : i.homeAirport ? "Your agents are searching" : "Add your airport", detail: flightDone ? "Your agents plan the rest of the trip" : i.homeAirport ? "Checked every morning" : "Then they watch fares for you" },
    { track: "settle", label: TRACK_TAB.settle, hash: "settle", status: status("settle"), main: task("arrival.guide")?.state === "done" ? `Your ${i.city} guide is ready` : picks ? `Your ${i.city} guide by ${dayLabel(picks)}` : `Your ${i.city} guide`, detail: i.events > 0 ? `${i.events} thing${i.events === 1 ? "" : "s"} on this week` : picks ? `City picks start ${dayLabel(picks)}` : "Events in your field, every week" },
  ];
}
