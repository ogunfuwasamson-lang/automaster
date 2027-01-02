import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { loadProfile } from "@/lib/profile";
import { CHAPTERS, type Level } from "@/lib/profile-chapters";
import type { PortalDetails } from "@/lib/portal-fields";
import { QuestionDeck } from "@/components/profile/question-deck";
import { Back } from "@/components/ui/page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Application profile" };

export default async function ChapterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const chapter = CHAPTERS.find((c) => c.id === id);
  if (!chapter) notFound();
  const auth = await requireUser();
  if (!auth) return null;
  const { data } = await admin().from("profiles").select("portal_details, profile").eq("id", auth.user.id).single();
  const level = (loadProfile(data?.profile).goals.study_level as Level | null) ?? null;
  return (
    <div className="mx-auto max-w-3xl">
      <Back href="/profile?tab=chapters">What forms ask</Back>
      <div className="mt-2">
        <QuestionDeck initial={(data?.portal_details as PortalDetails) ?? {}} level={level} chapterId={chapter.id} />
      </div>
    </div>
  );
}
