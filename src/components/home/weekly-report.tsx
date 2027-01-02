"use client";
import { Fragment, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUp, X } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { ThingPic } from "@/components/ui/soft";

export interface ReportItem {
  title: string;
  body: string;
  label: string;
  action: string;
}
export interface WeeklyReport {
  kind: "weekly";
  week_of: string;
  next_on: string;
  headline: string;
  working: string;
  pivot: string;
  items: ReportItem[];
  stats: { value: string; label: string }[];
  closing: string;
  dismissed?: number[];
}

const href = (action: string) => (action.startsWith("open:") ? action.slice(5) : action.startsWith("chat:") ? `/dashboard?chat=open&say=${encodeURIComponent(action.slice(5).slice(0, 300))}` : "/dashboard");
const nice = (d: string, weekday: "long" | "short" = "long") => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday, day: "numeric", month: "short", timeZone: "UTC" });

// **bold** in the report's copy
function Rich({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <>
      {parts.map((p, i) => (i % 2 ? <strong key={i} className="font-semibold text-foreground">{p}</strong> : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

// the report itself: headline, the numbers, what's working, the few things holding the season back, the close
export function ReportBody({ id, r, onDismiss }: { id: string; r: WeeklyReport; onDismiss?: (i: number) => void }) {
  const [hidden, setHidden] = useState<number[]>(r.dismissed ?? []);
  const items = r.items.map((it, i) => ({ it, i })).filter(({ i }) => !hidden.includes(i));
  return (
    <article>
      <h2 className="max-w-[24ch] text-balance font-serif text-[34px] leading-[1.06] md:text-[46px]">{r.headline}</h2>
      {r.stats.length > 0 && (
        <dl className="mt-6 grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {r.stats.map((s) => (
            <div key={s.label} className="flex flex-col-reverse justify-end rounded-[22px] bg-soft px-4 pb-4 pt-3.5">
              <dt className="mt-1.5 text-[15px] leading-[1.25] text-muted">{s.label}</dt>
              <dd className="font-serif text-[36px] leading-none tabular">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-7 max-w-[66ch] space-y-4 text-[17px] leading-[1.55]">
        <p>
          <Rich text={r.working} />
        </p>
        <p>
          <Rich text={r.pivot} />
        </p>
      </div>
      {items.length > 0 && (
        <ol className="mt-7 space-y-3">
          {items.map(({ it, i }, n) => (
            <li key={i} className="flex gap-4 rounded-[26px] bg-soft p-5 [--quiet:var(--surface)] md:gap-5 md:p-7">
              <span className="w-6 shrink-0 font-serif text-[30px] leading-none text-brand">{n + 1}</span>
              <div className="min-w-0">
                <h3 className="text-[18.5px] font-[650] leading-[1.25]">{it.title}</h3>
                <p className="mt-1.5 max-w-[60ch] text-[16.5px] leading-[1.5]">
                  <Rich text={it.body} />
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <ButtonLink href={href(it.action)}>{it.label}</ButtonLink>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setHidden((h) => [...h, i]);
                      onDismiss?.(i);
                      fetch(`/api/reports/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ dismiss: i }) }).catch(() => {});
                    }}
                  >
                    Not for me
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-7 max-w-[66ch] text-[17px] leading-[1.55]">
        <Rich text={r.closing} />
      </p>
      <p className="mt-5 text-[15.5px] text-muted">The next one comes on {nice(r.next_on)}.</p>
    </article>
  );
}

// the week's report has a row on the home page until it's been opened (app/(app)/dashboard reads this)
const markSeen = (id: string) => {
  document.cookie = `iw_report_seen=${encodeURIComponent(id)}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
};

// the report as a window over the home page. it opens when they ask for it (its row on the page, or the link in the email):
// it used to open by itself over the first thing they had to do
export function WeeklyReportDialog({ id, r }: { id: string; r: WeeklyReport }) {
  const router = useRouter();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState("");
  useEffect(() => {
    const asked = params.get("report");
    if (asked === id || asked === "latest") setOpen(true);
  }, [id, params]);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener("ivw:open-report", on);
    return () => window.removeEventListener("ivw:open-report", on);
  }, []);
  const close = () => {
    markSeen(id);
    setOpen(false);
    if (params.get("report")) router.replace("/dashboard", { scroll: false });
    else router.refresh();
  };
  return (
    <Dialog.Root open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-shade fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content onOpenAutoFocus={(e) => e.preventDefault()} className="sheet fixed inset-x-0 bottom-0 top-5 z-50 flex flex-col overflow-hidden rounded-t-[28px] bg-surface outline-none md:inset-x-auto md:bottom-6 md:left-1/2 md:top-6 md:w-[min(920px,calc(100vw-48px))] md:-translate-x-1/2 md:rounded-[32px]">
          <header className="flex items-center gap-3 px-5 pb-3 pt-4 md:px-10 md:pt-7">
            <ThingPic thing="calendar" size={52} />
            <div className="min-w-0 flex-1">
              <Dialog.Title className="text-[18px] font-[650] leading-tight">Your week</Dialog.Title>
              <Dialog.Description className="text-[15px] text-muted">{nice(r.week_of)}</Dialog.Description>
            </div>
            <ButtonLink href="/reports" variant="secondary" className="max-md:hidden">
              Past reports
            </ButtonLink>
            <Dialog.Close className="grid size-11 shrink-0 place-items-center rounded-full bg-soft transition-colors hover:bg-soft-line/70" aria-label="Close">
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 pt-4 md:px-10 md:pb-12">
            <ReportBody id={id} r={r} />
          </div>
          <form
            className="px-4 pb-[calc(14px+env(safe-area-inset-bottom))] pt-2 md:px-10 md:pb-7"
            onSubmit={(e) => {
              e.preventDefault();
              const t = ask.trim();
              if (!t) return;
              markSeen(id);
              setOpen(false);
              router.push(`/dashboard?chat=open&say=${encodeURIComponent(`About my weekly report: ${t}`.slice(0, 500))}`);
            }}
          >
            <div className="flex min-h-[54px] items-center rounded-full bg-soft pl-5 pr-1.5 focus-within:shadow-[inset_0_0_0_2px_var(--foreground)]">
              <input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Ask about this week" className="min-w-0 flex-1 bg-transparent text-[16.5px] outline-none placeholder:text-muted" aria-label="Ask about this report" />
              <button type="submit" disabled={!ask.trim()} className="grid size-11 place-items-center rounded-full bg-ink text-on-ink transition-opacity disabled:opacity-30" aria-label="Ask">
                <ArrowUp className="size-5" aria-hidden />
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// asks for the first report, before Monday's
export function ReportButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const r = await fetch("/api/reports", { method: "POST" }).catch(() => null);
        const j = r ? ((await r.json().catch(() => ({}))) as { id?: string }) : {};
        setBusy(false);
        if (j.id) router.push(`/dashboard?report=${j.id}`);
        router.refresh();
      }}
    >
      {busy ? "Writing it…" : "Write this week's report"}
    </Button>
  );
}
