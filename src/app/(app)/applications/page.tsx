import { Plus } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { applicationsView, type Pass } from "@/lib/app/applications";
import { Empty, PageHeader, Section } from "@/components/ui/page";
import { Filters } from "@/components/ui/chip";
import { ButtonLink } from "@/components/ui/button";
import { SchoolCard } from "@/components/home/card";
import { passCard, PhonePass } from "@/components/apps/pass";
import { BlockedBanner } from "@/components/runner/blocked-banner";
import { appStoreUrl } from "@/lib/app-store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Applications" };

// whose turn each one is, in the order the student would want them: theirs first
const PARTS: { id: Pass["who"]; title: string; chip: string }[] = [
  { id: "you", title: "Your turn", chip: "Your turn" },
  { id: "agents", title: "With your agents", chip: "With your agents" },
  { id: "school", title: "With the schools", chip: "With the schools" },
  { id: "done", title: "Decided", chip: "Decided" },
];

export default async function Applications({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const { show } = await searchParams;
  const { items, counts, blocked } = await applicationsView(auth);
  const only = PARTS.find((p) => p.id === show && counts[p.id])?.id ?? null;
  const parts = PARTS.map((p) => ({ ...p, items: items.filter((i) => i.who === p.id) })).filter((p) => p.items.length && (!only || p.id === only));

  return (
    <>
      <PageHeader
        title="Applications"
        actions={
          <ButtonLink href="/shortlist" variant="secondary" className="max-md:size-11 max-md:!px-0">
            <Plus className="size-5" aria-hidden />
            <span className="max-md:sr-only">Start another</span>
          </ButtonLink>
        }
      />
      {items.length ? (
        <>
          <Filters
            label="Which applications"
            className="mb-5 lg:mb-6"
            items={[{ href: "/applications", label: "All", count: counts.all, on: !only }, ...PARTS.filter((p) => counts[p.id]).map((p) => ({ href: `/applications?show=${p.id}`, label: p.chip, count: counts[p.id], on: only === p.id }))]}
          />
          <BlockedBanner count={blocked} appUrl={appStoreUrl()} />
          {/* a computer shows them all in one go, theirs first: each card says whose turn it is */}
          <ul className="hidden gap-4 md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {parts.flatMap((p) =>
              p.items.map((i) => (
                <li key={i.id}>
                  <SchoolCard card={passCard(i)} />
                </li>
              )),
            )}
          </ul>
          <div className="space-y-7 md:hidden">
            {parts.map((p) => (
              <Section key={p.id} title={p.title}>
                <ul className="space-y-2.5">
                  {p.items.map((i) => (
                    <li key={i.id}>
                      <PhonePass pass={i} />
                    </li>
                  ))}
                </ul>
              </Section>
            ))}
          </div>
        </>
      ) : (
        <Empty thing="pen" title="Start your first application" body="Pick a programme on your shortlist. Your agents find out what it asks for and write the first drafts." action={<ButtonLink href="/shortlist">See my shortlist</ButtonLink>} />
      )}
    </>
  );
}
