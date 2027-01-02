import { requireUser } from "@/lib/supabase/server";
import { loadToday } from "@/lib/today-data";
import { JourneyMap } from "@/components/home/journey-map";
import { PageHeader } from "@/components/ui/page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your road to the first day" };

// the whole road, from the profile to the first day in school: every stop, and what's theirs at each
export default async function JourneyPage() {
  const auth = await requireUser();
  if (!auth) return null;
  const { map } = await loadToday(auth.user.id);
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Your road to the first day" description="Every stop from your profile to your first class. Open one to see what's yours there." />
      <JourneyMap map={map} userId={auth.user.id} />
    </div>
  );
}
