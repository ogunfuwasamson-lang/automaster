import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Smartphone } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page";
import { NumberedSteps } from "@/components/ui/steps";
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
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader thing="phone" title={school ? `Finish ${school} on your phone` : "Get the Ivyward app"} description="Some schools' sites only trust your own phone. In the app, your agents fill in those forms there." />
      <NumberedSteps
        steps={[
          {
            title: "Get the app",
            body: (
              <>
                <div className="flex flex-wrap gap-2">
                  {offered.map((s) => (
                    <ButtonLink key={s.name} href={s.href} external size="lg">
                      <Smartphone className="size-[18px]" aria-hidden />
                      Open {s.name}
                    </ButtonLink>
                  ))}
                </div>
                <p className="text-muted max-md:hidden">On a computer? Search for Ivyward in {stores.map((s) => `${s.name} on your ${s.phone}`).join(", or ")}.</p>
              </>
            ),
          },
          {
            title: "Sign in the way you do here",
            body: (
              <p className="text-muted">
                {auth.user.email ? (
                  <>
                    Your account is <span className="font-semibold text-foreground">{auth.user.email}</span>.
                  </>
                ) : (
                  "Use the same email."
                )}{" "}
                Everything you&apos;ve done is there.
              </p>
            ),
          },
          { title: school ? `Open ${school}'s form` : "Open the form that's waiting", body: <p className="text-muted">It&apos;s the first thing on Home. Your agents fill it in while you watch. You check every answer, and you press Submit.</p> },
        ]}
      />
      <p className="mt-6 text-[16px] leading-[1.45] text-muted">
        {stores.length === 1 ? `No ${stores[0].phone}, or you'd rather use a computer?` : "You'd rather use a computer?"}{" "}
        <Link href={`/connect-chrome${id ? `?then=${id}` : ""}`} className="font-semibold text-foreground underline underline-offset-4">
          Add Ivyward to Chrome
        </Link>
        .
      </p>
    </div>
  );
}
