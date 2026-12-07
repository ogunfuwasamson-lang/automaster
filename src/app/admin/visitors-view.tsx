import { admin } from "@/lib/supabase/admin";
import { Daily, Empty, Kpis, Panel, Stat, Table } from "./views";
import type { Range } from "./range";

// every visitor, not only the ones who sign up (lib/visits, counting since 29 Nov 2026): where they came from, which
// campaign, country, device and app browser, the pages they land on, and how many of each signed up in the period.
// One database call (visit_report) does the counting.

type Row = { k: string; visitors: number; signed_up: number };
type Report = {
  pageviews: number;
  visitors: number;
  sessions: number;
  signed_up: number;
  signups_in_period: number;
  daily: { day: string; visitors: number; pageviews: number }[];
  by: Partial<Record<"source" | "campaign" | "country" | "device" | "in_app" | "landing", Row[]>>;
  pages: { k: string; views: number; visitors: number }[];
};

const pct = (n: number, of: number) => (of ? `${((n / of) * 100).toFixed(n && n / of < 0.1 ? 1 : 0)}%` : "·");
const td = "px-4 py-2.5 tabular-nums";
const regions = (() => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
})();
const countryName = (c: string) => (c === "??" ? "Unknown" : (regions?.of(c) ?? c));
const APP: Record<string, string> = { none: "Regular browser", telegram: "Telegram", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", linkedin: "LinkedIn", snapchat: "Snapchat", x: "X", whatsapp: "WhatsApp", "android-app": "Another Android app" };

function Breakdown({ title, note, rows, label = (k: string) => k, total }: { title: string; note?: string; rows: Row[] | undefined; label?: (k: string) => string; total: number }) {
  const list = rows ?? [];
  return (
    <Panel title={title} note={note} scroll="md">
      <Table head={["", "Visitors", "Share", "Signed up", "Conversion"]} min="30rem">
        {list.length ? (
          list.map((r) => (
            <tr key={r.k}>
              <td className="max-w-[16rem] truncate px-4 py-2.5" title={r.k}>
                {label(r.k)}
              </td>
              <td className={td}>{r.visitors.toLocaleString()}</td>
              <td className={`${td} text-muted`}>{pct(r.visitors, total)}</td>
              <td className={td}>{r.signed_up}</td>
              <td className={td}>{pct(r.signed_up, r.visitors)}</td>
            </tr>
          ))
        ) : (
          <Empty cols={5}>No visits in this period.</Empty>
        )}
      </Table>
    </Panel>
  );
}

export async function VisitorsView({ range: r }: { range: Range }) {
  const { data, error } = await admin().rpc("visit_report", { p_from: r.from, p_to: r.to });
  if (error) return <p className="text-sm text-stop">Couldn&apos;t load visits: {error.message}</p>;
  if (!data) return <p className="text-sm text-muted">No visit data yet.</p>;
  const rep = data as Report;
  const daily = new Map(rep.daily.map((d) => [String(d.day).slice(0, 10), d.visitors]));
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted">
        Every visitor to the site, counted once per browser, from 29 Nov 2026. A visitor &quot;signed up&quot; when they created an account in {r.label}. Telegram on iPhone opens links in a
        browser that looks like Safari, so those visits show as a regular browser; their campaign tag still shows where they came from. Cross-check with{" "}
        <a className="underline underline-offset-4" href="https://dash.cloudflare.com/?to=/:account/web-analytics" target="_blank" rel="noreferrer">
          Cloudflare Web Analytics
        </a>
        .
      </p>
      <Kpis>
        <Stat label="Visitors" value={rep.visitors.toLocaleString()} sub={r.label} />
        <Stat label="Visits" value={rep.sessions.toLocaleString()} sub="a visit ends after 30 min idle" />
        <Stat label="Page views" value={rep.pageviews.toLocaleString()} sub={`${rep.visitors ? (rep.pageviews / rep.visitors).toFixed(1) : 0} per visitor`} />
        <Stat label="Visitors who signed up" value={rep.signed_up.toLocaleString()} sub={`${pct(rep.signed_up, rep.visitors)} of visitors`} tone={rep.signed_up ? "go" : undefined} />
        <Stat label="All sign-ups" value={rep.signups_in_period.toLocaleString()} sub="includes WhatsApp and people seen before tracking began" />
      </Kpis>
      <Panel title="Visitors per day" note={r.label}>
        <Daily values={daily} label="Visitors" range={r} />
      </Panel>
      <div className="grid gap-4 xl:grid-cols-2">
        <Breakdown title="Where they came from" note="Campaign tag (utm_source), else the referring site, else direct" rows={rep.by.source} total={rep.visitors} />
        <Breakdown title="Campaign" note="utm_campaign in the link" rows={rep.by.campaign} total={rep.visitors} />
        <Breakdown title="Country" note="From Cloudflare" rows={rep.by.country} label={countryName} total={rep.visitors} />
        <Breakdown title="Landing page" note="The first page they opened" rows={rep.by.landing} total={rep.visitors} />
        <Breakdown title="Device" rows={rep.by.device} label={(k) => k[0].toUpperCase() + k.slice(1)} total={rep.visitors} />
        <Breakdown title="App browser" note="Visits opened inside another app" rows={rep.by.in_app} label={(k) => APP[k] ?? k} total={rep.visitors} />
      </div>
      <Panel title="Most viewed pages" note={r.label} scroll="md">
        <Table head={["Page", "Views", "Visitors"]} min="28rem">
          {rep.pages.length ? (
            rep.pages.map((p) => (
              <tr key={p.k}>
                <td className="max-w-[28rem] truncate px-4 py-2.5" title={p.k}>
                  {p.k}
                </td>
                <td className={td}>{p.views.toLocaleString()}</td>
                <td className={td}>{p.visitors.toLocaleString()}</td>
              </tr>
            ))
          ) : (
            <Empty cols={3}>No visits in this period.</Empty>
          )}
        </Table>
      </Panel>
    </div>
  );
}
