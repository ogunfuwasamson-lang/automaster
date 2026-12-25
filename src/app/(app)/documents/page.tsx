import { CircleCheck, CircleDashed, Clock, FileText, LoaderCircle, TriangleAlert } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { PageHeader, Section, Empty } from "@/components/ui/page";
import { Uploader } from "./uploader";
import { DOC_KINDS } from "@/lib/doc-kinds";
import { RetryButton } from "./retry-button";
import { DeleteDoc } from "./delete-button";
import { AutoRefresh } from "../shortlist/controls";
import Link from "next/link";
import { aiDown } from "@/lib/ai-health";
import { appNeeds, docState, heldDocs } from "@/lib/doc-data";
import { docChecklist, docCount, inSentence } from "@/lib/doc-checklist";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documents" };

const KIND_LABEL: Record<string, string> = Object.fromEntries(DOC_KINDS);
const NEEDED: [string, string, string][] = [
  ["cv", "CV or résumé", "Every application form asks for one"],
  ["transcript", "Transcript", "Most application forms ask for unofficial copies first"],
  ["degree_certificate", "Degree certificate", "Needed for master's and PhD"],
  ["test_score", "Test scores", "Only if your schools want them"],
];

export default async function Documents() {
  const auth = await requireUser();
  if (!auth) return null;
  const { data: docs } = await auth.sb.from("documents").select("id, kind, filename, status, extracted, created_at").order("created_at", { ascending: false });
  const list = docs ?? [];
  const down = list.some((d) => d.status === "uploaded") && (await aiDown().catch(() => false));
  const reading = list.some((d) => docState(d, down) === "reading");
  const waiting = list.filter((d) => docState(d, down) === "waiting").length;
  // applications being written: how many of each one's documents are in (lib/doc-checklist)
  const { data: working } = await auth.sb.from("applications").select("id, target_deadline, programs(name, degree, schools(name))").in("status", ["preparing", "ready_for_review", "packet_approved"]).order("target_deadline", { ascending: true, nullsFirst: false }).limit(8);
  const workingList = (working ?? []) as unknown as { id: string; target_deadline: string | null; programs: { name: string; degree: string | null; schools: { name: string } } | null }[];
  const perApp = workingList.length
    ? await Promise.all([heldDocs(auth.user.id), appNeeds(auth.user.id, workingList.map((a) => a.id))])
        .then(([held, needs]) => workingList.map((a) => ({ a, c: needs.get(a.id) ? docCount(docChecklist(needs.get(a.id)!, held)) : null })))
        .catch(() => [])
    : [];
  const has = (k: string) => list.some((d) => (d.kind === k || (k === "degree_certificate" && d.kind === "degree_cert")) && d.status !== "failed");

  return (
    <div className="mx-auto max-w-4xl">
      {reading && <AutoRefresh every={10000} />}
      <PageHeader title="Documents" description="Upload once. Agents read each file into your profile and attach it where application forms ask. No passport needed." />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0 space-y-8">
          <Uploader userId={auth.user.id} pickerKey={process.env.GOOGLE_PICKER_KEY ?? process.env.NEXT_PUBLIC_GOOGLE_PICKER_KEY ?? ""} />

          <Section title={list.length ? `Your files (${list.length})` : "Your files"}>
            {waiting > 0 && (
              <p className="mb-3 text-sm leading-relaxed text-muted">
                {waiting === 1 ? "One file is in and waiting to be read." : `${waiting} files are in and waiting to be read.`} Your agents are catching up. You don&apos;t need to add {waiting === 1 ? "it" : "them"} again.
              </p>
            )}
            {list.length ? (
              <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface shadow-card">
                {list.map((d) => {
                  const ex = (d.extracted ?? {}) as { summary?: string; issues?: string[]; error?: string; unreadable?: boolean };
                  const state = docState(d, down);
                  const busy = state === "reading";
                  return (
                    <li key={d.id} className="flex gap-3 px-4 py-3.5 text-sm sm:px-5">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"><FileText className="size-[18px]" aria-hidden /></span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-3">
                          <span className="min-w-0">
                            <span className="block truncate font-bold">{d.filename}</span>
                            <span className="text-xs text-muted">{KIND_LABEL[d.kind] ?? KIND_LABEL[d.kind === "degree_cert" ? "degree_certificate" : "other"]}</span>
                          </span>
                          <span className={`ml-auto inline-flex shrink-0 items-center gap-1 text-xs font-medium ${d.status === "failed" ? "text-stop" : d.status === "extracted" ? "text-go" : "text-muted"}`}>
                            {busy ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : d.status === "extracted" ? <CircleCheck className="size-3.5" aria-hidden /> : d.status === "failed" ? <TriangleAlert className="size-3.5" aria-hidden /> : <Clock className="size-3.5" aria-hidden />}
                            {busy ? "Reading" : d.status === "extracted" ? "Read" : d.status === "failed" ? "Couldn't read" : "Waiting"}
                          </span>
                          <DeleteDoc id={d.id} name={d.filename} />
                        </div>
                        {ex.summary && <p className="leading-relaxed text-muted">{ex.summary}</p>}
                        {ex.issues?.length ? (
                          <ul className="space-y-0.5 text-foreground">
                            {ex.issues.map((i) => (
                              <li key={i} className="flex gap-1.5">
                                <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-signal" aria-hidden />
                                {i}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        {d.status === "failed" && ex.unreadable ? (
                          // the agents can't read this kind of file: what to upload instead, no Retry (it can't work)
                          <p className="pt-1 leading-relaxed text-foreground">{ex.error} Then delete this one.</p>
                        ) : d.status === "failed" && (
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <span className="text-xs text-muted">
                              {/credit|budget|rate.?limit|overloaded/i.test(ex.error ?? "") ? "Reading is paused for a moment. Try again shortly." : (ex.error ?? "").slice(0, 160) || "Something went wrong reading this file."}
                            </span>
                            <RetryButton id={d.id} />
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty title="Nothing uploaded yet" body="Start with your CV. It fills most of your profile in one go." />
            )}
          </Section>
        </div>

        <aside className="space-y-3">
          {perApp.some((x) => x.c) && (
            <>
              <h2 className="text-sm font-semibold">For your applications</h2>
              <ul className="space-y-2.5 rounded-3xl border border-line bg-surface p-4 text-sm shadow-card">
                {perApp.map(({ a, c }) =>
                  c ? (
                    <li key={a.id}>
                      <Link href={`/applications/${a.id}#documents`} className="block hover:text-brand">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-medium">{a.programs?.degree === "Scholarship" ? a.programs.name : a.programs?.schools.name}</span>
                          <span className={`shrink-0 text-xs ${c.missing.length ? "text-muted" : "text-go"}`}>
                            {c.done} of {c.total}
                          </span>
                        </span>
                        {c.missing.length ? <span className="block truncate text-xs text-muted">Needs: {c.missing.map((m) => inSentence(m.label)).join(", ")}</span> : null}
                      </Link>
                    </li>
                  ) : null,
                )}
              </ul>
            </>
          )}
          <h2 className="text-sm font-semibold">What application forms ask for</h2>
          <ul className="space-y-3 rounded-3xl border border-line bg-surface shadow-card p-4 text-sm">
            {NEEDED.map(([k, label, hint]) => (
              <li key={k} className="flex gap-2.5">
                {has(k) ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-go" aria-hidden /> : <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />}
                <span>
                  <span className={`block ${has(k) ? "" : "font-medium"}`}>{label}</span>
                  <span className="text-xs text-muted">{hint}</span>
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
