import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Smartphone } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { appStores } from "@/lib/app-store";
import { admin } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Get the Ivyward app" };

// a school's site only lets the applicant's own device in: the app on their phone is the way to finish it, and Chrome on a
// computer is there for anyone who'd rather
export default async function Page({ searchParams }: { searchParams: Promise<{ then?: string }> }) {
  const auth = await requireUser();
  if (!auth) return null;
  const { then } = await searchParams;
  const id = then && /^[0-9a-f-]{36}$/.test(then) ? then : null;
  const { apple, google } = appStores();
  if (!apple && !google) redirect(`/connect-chrome${id ? `?then=${id}` : ""}`);
  // the store of the phone they're holding comes first. on a computer: both
  const agent = (await headers()).get("user-agent") ?? "";
  const stores = [
    { name: "the App Store", phone: "iPhone", href: apple, theirs: /iPhone|iPad/.test(agent) },
    { name: "Google Play", phone: "Android phone", href: google, theirs: /Android/.test(agent) },
  ].filter((s): s is typeof s & { href: string } => !!s.href);
  const mine = stores.filter((s) => s.theirs);
  const offered = mine.length ? mine : stores;
  let school: string | null = null;
  if (id) {
    const { data } = await admin().from("applications").select("programs(schools(name))").eq("id", id).eq("user_id", auth.user.id).maybeSingle();
    school = (data?.programs as unknown as { schools: { name: string } } | null)?.schools?.name ?? null;
  }
  const steps: [string, React.ReactNode][] = [
    [
      "Get the app",
      <>
        <div key="stores" className="flex flex-wrap gap-2">
          {offered.map((s) => (
            <ButtonLink key={s.name} href={s.href} external variant="signal" className="h-12">
              <Smartphone className="size-4" aria-hidden />
              Open {s.name}
            </ButtonLink>
          ))}
        </div>
        <p key="where" className="text-muted max-sm:hidden">On a computer? Search for Ivyward in {stores.map((s) => `${s.name} on your ${s.phone}`).join(", or ")}.</p>
      </>,
    ],
    ["Sign in the way you do here", <p key="in">{auth.user.email ? <>Your account is <span className="font-semibold">{auth.user.email}</span>.</> : "Use the same email."} Everything you&apos;ve done is there.</p>],
    [school ? `Open ${school}'s form` : "Open the form that's waiting", <p key="form">It&apos;s the first thing on Home. The agents fill it in while you watch, you check every answer, and you press Submit.</p>],
  ];
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={school ? `Finish ${school} on your phone` : "Get the Ivyward app"} description="Some schools' sites only trust your own device. In the app, your agents fill in those forms on your phone." />
      <ol className="space-y-3">
        {steps.map(([title, body], i) => (
          <li key={title} className="flex gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent/10 text-sm font-bold text-accent">{i + 1}</span>
            <div className="min-w-0 flex-1 space-y-3 text-sm leading-relaxed">
              <p className="text-[15px] font-semibold">{title}</p>
              {body}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-sm text-muted">
        {stores.length === 1 ? `No ${stores[0].phone}, or you'd rather use a computer?` : "You'd rather use a computer?"}{" "}
        <Link href={`/connect-chrome${id ? `?then=${id}` : ""}`} className="font-semibold text-foreground underline underline-offset-4">
          Add Ivyward to Chrome
        </Link>{" "}
        and the agents finish it there.
      </p>
    </div>
  );
}
