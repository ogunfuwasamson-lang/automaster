import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { schoolBook } from "@/lib/app/shared";
import { Empty, Notice, PageHeader, Section } from "@/components/ui/page";
import { Crest, softClass, SoftList, SoftRow, ThingPic } from "@/components/ui/soft";
import { UploadButtons } from "@/components/docs/upload-button";
import type { Thing } from "@/lib/look-art";
import { bigOf } from "@/lib/look-art";
import { Uploader } from "./uploader";
import { DOC_KINDS } from "@/lib/doc-kinds";
import { RetryButton } from "./retry-button";
import { DeleteDoc } from "./delete-button";
import { AutoRefresh } from "../shortlist/controls";
import { aiDown } from "@/lib/ai-health";
import { appNeeds, docState, heldDocs } from "@/lib/doc-data";
import { docChecklist, docCount, inSentence } from "@/lib/doc-checklist";

export const dynamic = "force-dynamic";
export const metadata = { title: "Documents" };

const KIND_LABEL: Record<string, string> = { ...Object.fromEntries(DOC_KINDS), degree_cert: Object.fromEntries(DOC_KINDS).degree_certificate };
const PICTURE: Record<string, Thing> = { cv: "idcard", transcript: "book", degree_certificate: "cap", degree_cert: "cap", test_score: "pen", english_letter: "chat", passport: "passport", reference_letter: "envelope", old_essay: "book", award: "medal", portfolio: "briefcase", financial: "coins", admission_letter: "envelope", visa_document: "passport", visa_decision: "passport", receipt: "card", booking: "plane" };
// what nearly every application form asks for
const NEEDED: [string, string, string][] = [
  ["cv", "CV", "Every form asks for one"],
  ["transcript", "Transcript", "Unofficial is fine to start"],
  ["degree_certificate", "Degree certificate", "For a master's or a PhD"],
  ["test_score", "Test scores", "If your schools want them"],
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
  const [{ data: working }, book] = await Promise.all([
    auth.sb.from("applications").select("id, target_deadline, programs(name, degree, schools(id, name, city, country))").in("status", ["preparing", "ready_for_review", "packet_approved"]).order("target_deadline", { ascending: true, nullsFirst: false }).limit(8),
    schoolBook(auth.sb),
  ]);
  const workingList = (working ?? []) as unknown as { id: string; target_deadline: string | null; programs: { name: string; degree: string | null; schools: { id: string; name: string; city: string | null; country: string | null } } | null }[];
  const perApp = workingList.length
    ? await Promise.all([heldDocs(auth.user.id), appNeeds(auth.user.id, workingList.map((a) => a.id))])
        .then(([held, needs]) => workingList.flatMap((a) => (needs.get(a.id) && a.programs ? [{ a, p: a.programs, c: docCount(docChecklist(needs.get(a.id)!, held)) }] : [])))
        .catch(() => [])
    : [];
  const has = (k: string) => list.some((d) => (d.kind === k || (k === "degree_certificate" && d.kind === "degree_cert")) && d.status !== "failed");

  return (
    <>
      {reading && <AutoRefresh every={10000} />}
      <PageHeader thing="docs" title="Documents" description="Add each paper once. Your agents read it, fill in your profile from it, and attach it where a form asks." />

      <Uploader userId={auth.user.id} pickerKey={process.env.GOOGLE_PICKER_KEY ?? process.env.NEXT_PUBLIC_GOOGLE_PICKER_KEY ?? ""} />

      <div className="mt-9 lg:mt-11 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-12">
        <div className="min-w-0 space-y-9">
          <Section title="What most forms ask for">
            <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-3">
              {NEEDED.map(([k, label, hint]) => {
                const inn = has(k);
                return (
                  <li key={k} className={`${softClass} !rounded-[24px] flex min-h-[204px] flex-col p-4`}>
                    <img src={bigOf(PICTURE[k])} alt="" loading="lazy" className="h-[62px] w-auto max-w-full self-start object-contain object-left" />
                    <span className="mt-3 text-[16.5px] font-semibold leading-[1.25]">{label}</span>
                    <span className="mt-0.5 text-[14.5px] leading-[1.3] text-muted">{hint}</span>
                    <span className="mt-auto pt-3">
                      {inn ? (
                        <span className="inline-flex min-h-10 items-center gap-1.5 text-[15.5px] font-semibold text-go">
                          <Check className="size-[18px]" strokeWidth={2.6} aria-hidden /> It&apos;s in
                        </span>
                      ) : (
                        <UploadButtons userId={auth.user.id} kind={k} compact label="Add it" />
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title="Your files" count={list.length || undefined}>
            {waiting > 0 && (
              <Notice tone="plain" className="mb-3">
                {waiting === 1 ? "One file is in, and waiting to be read." : `${waiting} files are in, and waiting to be read.`} Your agents are catching up. You don&apos;t need to add {waiting === 1 ? "it" : "them"} again.
              </Notice>
            )}
            {list.length ? (
              <ul className={`${softClass} px-4 md:px-5`}>
                {list.map((d, n) => {
                  const ex = (d.extracted ?? {}) as { summary?: string; issues?: string[]; error?: string; unreadable?: boolean };
                  const state = docState(d, down);
                  const failed = d.status === "failed", done = d.status === "extracted";
                  return (
                    <li key={d.id} className="flex items-stretch gap-3.5">
                      <span className="pt-3.5">
                        <ThingPic thing={PICTURE[d.kind] ?? "docs"} />
                      </span>
                      <div className={`min-w-0 flex-1 py-3.5 ${n ? "border-t border-soft-line" : ""}`}>
                        <div className="flex min-h-[46px] items-center justify-between gap-3">
                          <span className="min-w-0">
                            <span className="block text-[16.5px] font-semibold leading-[1.25]">{KIND_LABEL[d.kind] ?? KIND_LABEL.other}</span>
                            <span className="block truncate text-[15px] text-muted">{d.filename}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            <span className={`inline-flex items-center gap-1.5 text-[15px] font-semibold ${failed ? "text-stop" : done ? "text-go" : "font-normal text-muted"}`}>
                              {state === "reading" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
                              {state === "reading" ? "Reading" : done ? "Read" : failed ? "Couldn't read" : "Waiting"}
                            </span>
                            <DeleteDoc id={d.id} name={d.filename} />
                          </span>
                        </div>
                        {ex.summary && <p className="mt-1 max-w-[68ch] text-[15.5px] leading-[1.45] text-muted">{ex.summary}</p>}
                        {ex.issues?.length ? (
                          <ul className="mt-2 space-y-1.5">
                            {ex.issues.map((i) => (
                              <li key={i} className="flex gap-2.5 text-[15.5px] leading-[1.45]">
                                <TriangleAlert className="mt-0.5 size-[18px] shrink-0 text-signal" aria-hidden />
                                {i}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        {failed && ex.unreadable ? (
                          // the agents can't read this kind of file: what to upload instead, no Retry (it can't work)
                          <p className="mt-1 text-[15.5px] leading-[1.45]">{ex.error} Then delete this one.</p>
                        ) : failed ? (
                          <div className="mt-2 flex flex-wrap items-center gap-3">
                            <span className="min-w-0 flex-1 basis-52 text-[15.5px] leading-[1.45] text-muted">{/credit|budget|rate.?limit|overloaded/i.test(ex.error ?? "") ? "Reading is paused for a moment. Try again shortly." : (ex.error ?? "").slice(0, 160) || "Something went wrong reading this file."}</span>
                            <RetryButton id={d.id} />
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty title="Start with your CV" body="It fills most of your profile in one go." />
            )}
          </Section>
        </div>

        {perApp.length > 0 && (
          <aside className="mt-9 lg:mt-0">
            <Section title="For your applications">
              <SoftList>
                {perApp.map(({ a, p, c }) => {
                  const school = book.of(p.schools);
                  return (
                    <SoftRow
                      key={a.id}
                      href={`/applications/${a.id}#documents`}
                      picture={<Crest look={school.look} />}
                      title={p.degree === "Scholarship" ? p.name : school.short}
                      detail={c.missing.length ? `Needs your ${c.missing.map((m) => inSentence(m.label)).join(", ")}` : "Everything is in"}
                      side={<span className={`text-[15px] tabular ${c.missing.length ? "text-muted" : "font-semibold text-go"}`}>{`${c.done} of ${c.total}`}</span>}
                    />
                  );
                })}
              </SoftList>
            </Section>
          </aside>
        )}
      </div>
    </>
  );
}
