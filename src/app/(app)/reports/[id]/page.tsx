import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { Back } from "@/components/ui/page";
import { ReportBody, type WeeklyReport } from "@/components/home/weekly-report";

export const dynamic = "force-dynamic";
export const metadata = { title: "Weekly report" };

export default async function Report({ params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const { id } = await params;
  const { data } = await auth.sb.from("digests").select("id, content").eq("id", id).maybeSingle();
  if (!data || (data.content as { kind?: string }).kind !== "weekly") notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <Back href="/reports">Weekly reports</Back>
      <div className="mt-2">
        <ReportBody id={data.id} r={data.content as WeeklyReport} />
      </div>
    </div>
  );
}
