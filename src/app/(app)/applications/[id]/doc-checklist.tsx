"use client";
import { useState } from "react";
import Link from "next/link";
import { Check, Copy, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonClass } from "@/components/ui/button";
import { h2Class } from "@/components/ui/page";
import { softClass } from "@/components/ui/soft";
import { DocTrust, UploadButtons } from "@/components/docs/upload-button";
import type { DocRow } from "@/lib/doc-checklist";

// the documents this application needs (lib/doc-checklist): what's in, what's missing with what it unlocks, an
// upload (or photo) on each line, and a way through for what they don't have yet
export function DocChecklist({ userId, rows, done, total, letter }: { userId: string; rows: DocRow[]; done: number; total: number; letter: { subject: string; body: string } }) {
  const [showLetter, setShowLetter] = useState(false);
  const alt = "mt-1 inline-flex items-center gap-1.5 text-left text-[15px] font-semibold underline decoration-current/30 underline-offset-4 hover:decoration-current";
  return (
    <section id="documents" aria-labelledby="docs-h" className="scroll-mt-24">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id="docs-h" className={h2Class}>
          Documents
        </h2>
        <span className="text-[15px] text-muted tabular">
          {done} of {total} in
        </span>
      </div>
      <ul className={`${softClass} mt-1 px-4 md:px-5`}>
        {rows.map((r, n) => (
          <li key={r.id} className="flex items-stretch gap-3.5">
            <span aria-hidden className={`mt-[19px] grid size-6 shrink-0 place-items-center rounded-full ${r.state === "done" ? "bg-go text-white dark:text-neutral-950" : r.state === "agents" ? "bg-[#ffc968]" : "border-2 border-dashed border-muted/50"}`}>
              {r.state === "done" ? <Check className="size-3.5" strokeWidth={3} /> : r.state === "agents" ? <span className="size-2 rounded-full bg-[#3b2600]" /> : null}
            </span>
            <div className={`flex min-h-[62px] min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2.5 py-3.5 ${n ? "border-t border-soft-line" : ""}`}>
              <div className="min-w-0 flex-1 basis-56">
                <p className="text-[16.5px] font-semibold leading-[1.25]">
                  {r.label}
                  {r.state === "optional" ? <span className="ml-1.5 font-normal text-muted">if you have one</span> : null}
                </p>
                {r.state !== "done" && (r.detail ?? r.unlocks) && <p className="mt-0.5 text-[15px] leading-[1.35] text-muted">{r.detail ?? r.unlocks}</p>}
                {r.state !== "done" && r.alt ? (
                  r.alt.letter ? (
                    <button type="button" onClick={() => setShowLetter((v) => !v)} className={alt}>
                      {r.alt.label}
                    </button>
                  ) : r.alt.href ? (
                    <Link href={r.alt.href} className={alt}>
                      {r.alt.label}
                    </Link>
                  ) : (
                    <p className="mt-1 text-[15px] leading-[1.35]">{r.alt.label}</p>
                  )
                ) : null}
              </div>
              {r.kind && r.state !== "done" && r.state !== "agents" ? <UploadButtons userId={userId} kind={r.kind} compact label={r.state === "optional" ? "Add" : "Add it"} /> : null}
            </div>
          </li>
        ))}
      </ul>
      {showLetter && (
        <div className="mt-3 rounded-[26px] p-5 shadow-[inset_0_0_0_1.5px_var(--line)] md:p-6">
          <p className="text-[17px] font-semibold">Send this to your university&apos;s registry or exams office</p>
          <p className="mt-1 text-[15px] text-muted">Subject: {letter.subject}</p>
          <pre className="mt-3 whitespace-pre-wrap font-sans text-[16px] leading-[1.5]">{letter.body}</pre>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => navigator.clipboard.writeText(`${letter.subject}\n\n${letter.body}`).then(() => toast.success("Copied"), () => toast.error("Couldn't copy"))}>
              <Copy className="size-4" aria-hidden />
              Copy the email
            </Button>
            <a href={`mailto:?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(letter.body)}`} className={buttonClass("secondary")}>
              <Mail className="size-4" aria-hidden />
              Open in your email
            </a>
          </div>
          <p className="mt-3 text-[15px] text-muted">When it arrives, add it on the English line above.</p>
        </div>
      )}
      <DocTrust className="mt-3" />
    </section>
  );
}
