import { requireUser } from "@/lib/supabase/server";
import { loadAhead } from "@/lib/ahead-data";
import { loadToday } from "@/lib/today-data";
import { AheadSection } from "@/components/home/ahead";
import { JourneyMap } from "@/components/home/journey-map";
import { PageHeader } from "@/components/ui/page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your road to the first day" };

// the whole road, from the profile to the first day in school: every stop, and what's theirs at each. before a school has
// said yes, the visa and the money for the countries they've picked come under it (lib/ahead)
export default async function JourneyPage({ searchParams }: { searchParams: Promise<{ for?: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const sp = await searchParams;
  const [{ map }, plans] = await Promise.all([loadToday(auth.user.id), loadAhead(auth.user.id, sp.for).catch(() => [])]);
  const ahead = !map.destination && plans.length > 0;
  const road = ahead ? { ...map, stages: map.stages.map((s) => (s.id === "visa" && !s.href ? { ...s, href: "#ahead", cta: "See when to start" } : s)) } : map;
  return (
    <>
      <PageHeader title="Your road to the first day" description={`${map.done} of ${map.stages.length} stops done. Open one to see what's yours there.`} />
      <JourneyMap map={road} userId={auth.user.id} />
      {ahead && <AheadSection plans={plans} first={sp.for} />}
    </>
  );
}
