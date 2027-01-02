"use client";
import { useState } from "react";
import { FileText, LoaderCircle, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { ActionIcon, actionRow, actionWords } from "@/components/ui/soft";

// a CV chosen and ordered for this program, from the applicant's own facts. made on request, downloaded as a PDF
export function CvButton({ id, has }: { id: string; has: boolean }) {
  const [ready, setReady] = useState(has);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    const r = await fetch(`/api/applications/${id}/cv`, { method: "POST" });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return void toast.error(j.error ?? "The CV couldn't be made just now.");
    setReady(true);
    toast.success(j.left_out ? `CV ready. ${j.left_out} line${j.left_out === 1 ? " was" : "s were"} left out because your profile doesn't back ${j.left_out === 1 ? "it" : "them"}.` : "CV ready.");
  };
  return ready ? (
    <span className="flex items-center gap-1">
      <a href={`/api/applications/${id}/cv`} className={actionRow} download>
        <ActionIcon icon={FileText} />
        <span className={actionWords}>Your CV for this programme</span>
      </a>
      <button type="button" className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-[var(--quiet)] hover:text-foreground" onClick={make} disabled={busy} aria-label={busy ? "Making it again" : "Make the CV again"} title="Make it again">
        <RotateCw className={`size-[18px] ${busy ? "animate-spin" : ""}`} aria-hidden />
      </button>
    </span>
  ) : (
    <button type="button" className={actionRow} onClick={make} disabled={busy} aria-busy={busy}>
      <ActionIcon icon={busy ? LoaderCircle : FileText} spin={busy} />
      <span className={actionWords}>{busy ? "Making your CV…" : "Make a CV for this programme"}</span>
    </button>
  );
}
