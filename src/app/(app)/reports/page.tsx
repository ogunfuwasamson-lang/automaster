import { requireUser } from "@/lib/supabase/server";
import { PageHeader, Empty } from "@/components/ui/page";
import { DayTile, SoftList, SoftRow } from "@/components/ui/soft";
import { ReportButton } from "@/components/home/weekly-report";

export const dynamic = "force-dynamic";
export const metadata = { title: "Weekly reports" };

export default async function Reports() {
  const auth = await requireUser();
  if (!auth) return null;
  const { data } = await auth.sb.from("digests").select("id, content, created_at").eq("content->>kind", "weekly").order("created_at", { ascending: false }).limit(52);
  const list = (data ?? []).filter((d) => (d.content as { kind?: string }).kind === "weekly");
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader thing="calendar" title="Weekly reports" description="Every Monday: what went well, what's in your way, and what to do about it." />
      {list.length ? (
        <SoftList>
          {list.map((d) => {
            const c = d.content as { headline: string; week_of: string; items?: { title: string }[] };
            return <SoftRow key={d.id} href={`/reports/${d.id}`} picture={<DayTile day={c.week_of} />} title={c.headline} detail={c.items?.length ? c.items.map((i) => i.title).slice(0, 2).join(". ") : undefined} />;
          })}
        </SoftList>
      ) : (
        <Empty title="No reports yet" body="The first one comes on Monday morning." action={<ReportButton />} />
      )}
    </div>
  );
}
