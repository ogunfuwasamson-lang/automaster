import Link from "next/link";
import type { MoveData } from "@/lib/move-data";
import { buttonClass } from "@/components/ui/button";

// once an offer is accepted, the application map folds into this line (redesign, 4 dec 2026): the move card above is
// the one picture of progress, and the applications are a tap away
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function AppsLine({ m }: { m: MoveData }) {
  const rows = m.offers.rows;
  const offers = rows.filter((r) => r.status === "admitted" || r.status === "accepted").length;
  const accepted = rows.filter((r) => r.status === "accepted").length;
  const waiting = rows.filter((r) => r.status === "admitted" && r.verified).sort((a, b) => (a.acceptBy ?? "9999").localeCompare(b.acceptBy ?? "9999"))[0];
  return (
    <section aria-labelledby="apps-line" className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-surface p-4 shadow-card sm:px-6">
      <div className="min-w-[240px] flex-1">
        <h2 id="apps-line" className="text-[16px] font-semibold">
          Your applications
        </h2>
        <p className="text-[14px] text-muted">
          {offers} offer{offers === 1 ? "" : "s"}, {accepted} accepted.
          {waiting ? ` ${waiting.school.split(",")[0]} needs your answer${waiting.acceptBy ? ` by ${Number(waiting.acceptBy.slice(8, 10))} ${MON[Number(waiting.acceptBy.slice(5, 7)) - 1]}` : ""}.` : ""}
        </p>
      </div>
      <Link href="/applications" className={buttonClass("secondary", "md", "h-11")}>
        See applications
      </Link>
    </section>
  );
}
