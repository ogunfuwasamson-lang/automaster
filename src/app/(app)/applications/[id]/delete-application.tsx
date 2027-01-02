"use client";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { ActionIcon, actionRow, actionWords } from "@/components/ui/soft";

const SENT = new Set(["submitted", "under_review", "interview", "waitlisted", "admitted", "accepted"]);

export function DeleteApplication({ id, school, status }: { id: string; school: string; status: string }) {
  const router = useRouter();
  const lines = [
    "Its essays and drafts, the plan behind them, and its fee and funding plans",
    "Your agents' progress on the application form, and any questions they were waiting on",
    "Anything your agents were about to do for it stops now",
    "School logins and emails with the school stay in School logins and Messages",
  ];
  if (SENT.has(status)) lines.unshift(`This only removes it from Ivyward. It doesn't withdraw the application you already sent to ${school}.`);
  return (
    <ConfirmDelete
      title={`Delete your ${school} application?`}
      lines={lines}
      word="delete"
      action="Delete application"
      trigger={
        <button type="button" className={`${actionRow} text-stop`}>
          <ActionIcon icon={Trash2} />
          <span className={actionWords}>Delete this application</span>
        </button>
      }
      onConfirm={async () => {
        const r = await fetch(`/api/applications/${id}`, { method: "DELETE" });
        if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't delete it");
        toast.success(`${school} application deleted`);
        router.replace("/applications");
        router.refresh();
      }}
    />
  );
}
