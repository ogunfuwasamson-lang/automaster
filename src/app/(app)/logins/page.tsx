import Link from "next/link";
import { Check, ExternalLink, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { schoolBook } from "@/lib/app/shared";
import { PageHeader, Empty } from "@/components/ui/page";
import { ButtonLink } from "@/components/ui/button";
import { Crest, softClass, ThingPic } from "@/components/ui/soft";
import { Tag } from "@/components/ui/chip";
import { Reveal, CopyText } from "./reveal";
import { AddLogin } from "./add";

export const dynamic = "force-dynamic";
export const metadata = { title: "School logins" };

const STATUS: Record<string, [string, "go" | "signal" | "plain"]> = {
  verified: ["Works", "go"],
  created: ["Not tried yet", "plain"],
  failed: ["The password changed", "signal"],
};

type School = { id: string; name: string; city?: string | null; country?: string | null };

export default async function Logins() {
  const auth = await requireUser();
  if (!auth) return null;
  const [{ data: apps }, { data: rows }, book] = await Promise.all([
    auth.sb.from("applications").select("id, portal_url, programs(schools(name))").not("status", "in", "(researching,dropped,withdrawn)").order("target_deadline"),
    admin()
      .from("portal_accounts")
      .select("id, application_id, portal_host, login_email, status, created_at, applications(id, portal_url, programs(name, schools(id, name, city, country)))")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false }),
    schoolBook(auth.sb),
  ]);
  const appList = ((apps ?? []) as unknown as { id: string; portal_url: string | null; programs: { schools: { name: string } } }[]).map((a) => ({ id: a.id, school: a.programs.schools.name, portal: a.portal_url }));
  const list = (rows ?? []) as unknown as {
    id: string;
    application_id: string | null;
    portal_host: string;
    login_email: string;
    status: string;
    created_at: string;
    applications: { id: string; portal_url: string | null; programs: { name: string; schools: School } } | null;
  }[];

  return (
    <div>
      <PageHeader thing="key" title="School logins" description="The accounts your agents use on schools' sites." actions={<AddLogin apps={appList} />} />
      {list.length ? (
        <>
          <ul className="grid gap-4 md:grid-cols-2">
            {list.map((l) => {
              const school = l.applications?.programs?.schools ? book.of(l.applications.programs.schools) : null;
              const [label, tone] = STATUS[l.status] ?? ["Saved", "plain"];
              const url = l.applications?.portal_url ?? `https://${l.portal_host}`;
              return (
                <li key={l.id} className={`${softClass} flex flex-col p-5 md:p-6`}>
                  <div className="flex items-start gap-3.5">
                    {school ? <Crest look={school.look} size={52} /> : <ThingPic thing="key" size={52} />}
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[19px] font-[650] leading-[1.2]">
                        {school && l.applications ? (
                          <Link href={`/applications/${l.applications.id}`} className="underline-offset-4 hover:underline">
                            {school.short}
                          </Link>
                        ) : (
                          l.portal_host
                        )}
                      </h2>
                      {school ? <p className="mt-0.5 text-[15px] text-muted [overflow-wrap:anywhere]">{l.portal_host}</p> : null}
                    </div>
                    <Tag tone={tone}>
                      {tone === "go" ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : null}
                      {label}
                    </Tag>
                  </div>
                  <dl className="mt-4">
                    <div className="flex min-h-[62px] items-center gap-3 border-t border-soft-line py-2">
                      <div className="min-w-0 flex-1">
                        <dt className="text-[15px] text-muted">Email or user ID</dt>
                        <dd className="truncate text-[16.5px] font-medium">{l.login_email}</dd>
                      </div>
                      <CopyText text={l.login_email} />
                    </div>
                    <div className="border-t border-soft-line">
                      <Reveal id={l.id} />
                    </div>
                  </dl>
                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    {l.status === "failed" ? <AddLogin apps={appList} fix={{ app: l.application_id, portal: url, login: l.login_email }} /> : null}
                    <ButtonLink href={url} external variant="secondary">
                      Open the site <ExternalLink className="size-4" aria-hidden />
                    </ButtonLink>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-5 flex items-start gap-2.5 text-[15.5px] leading-[1.4] text-muted">
            <ShieldCheck className="mt-0.5 size-[19px] shrink-0 text-go" aria-hidden />
            Passwords are encrypted, and only used on the site they&apos;re for.
          </p>
        </>
      ) : (
        <Empty thing="key" title="No logins yet" body="When a school wants an account, your agents make one with your email and keep it here." />
      )}
    </div>
  );
}
