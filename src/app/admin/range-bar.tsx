import Link from "next/link";
import { PRESETS, keep, type Range } from "./range";

// the period picker: preset segments, or any two dates behind "Dates". plain links and a GET form, so it works
// without JavaScript and the chosen period stays in the url (shareable, and the back button walks through it)
export function RangeBar({ range, view, everyone, id }: { range: Range; view: string; everyone: boolean; id?: string }) {
  const base = (key: string) => {
    const q = keep({ ...range, key }, everyone);
    if (key !== "30d") q.set("range", key);
    else q.delete("range");
    q.delete("from");
    q.delete("to");
    if (view !== "overview") q.set("view", view);
    if (id) q.set("id", id);
    const s = q.toString();
    return s ? `/admin?${s}` : "/admin";
  };
  const custom = range.key === "custom";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Period" className="flex flex-wrap gap-0.5 rounded-[10px] border border-line bg-surface p-[3px]">
        {PRESETS.map(([key, label]) => {
          const on = range.key === key;
          return (
            <Link key={key} href={base(key)} aria-current={on ? "true" : undefined} className={`rounded-[7px] px-3 py-1.5 text-[13px] transition ${on ? "bg-ink font-medium text-on-ink" : "text-neutral-600 hover:text-foreground dark:text-neutral-400"}`}>
              {label}
            </Link>
          );
        })}
      </div>
      <details className="relative">
        <summary className={`cursor-pointer list-none rounded-[10px] border px-3 py-[7px] text-[13px] marker:hidden ${custom ? "border-foreground bg-ink font-medium text-on-ink" : "border-line text-neutral-600 hover:text-foreground dark:text-neutral-400"}`}>{custom ? range.label : "Dates"}</summary>
        <form method="get" action="/admin" className="absolute right-0 z-30 mt-2 flex w-max max-w-[calc(100vw-2rem)] flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3 text-[13px] shadow-lift">
          {view !== "overview" && <input type="hidden" name="view" value={view} />}
          {id && <input type="hidden" name="id" value={id} />}
          {everyone && <input type="hidden" name="all" value="1" />}
          <label className="flex items-center gap-1.5">
            <span className="text-muted">From</span>
            <input type="date" name="from" defaultValue={custom ? range.from.slice(0, 10) : ""} className="rounded-lg border border-line bg-background px-2 py-1" />
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-muted">to</span>
            <input type="date" name="to" defaultValue={custom ? range.to.slice(0, 10) : ""} className="rounded-lg border border-line bg-background px-2 py-1" />
          </label>
          <button type="submit" className="tap rounded-lg bg-ink px-3 py-1.5 font-medium text-on-ink">
            Show
          </button>
        </form>
      </details>
    </div>
  );
}
