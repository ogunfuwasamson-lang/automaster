"use client";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";

// a destructive action that can't be undone: says exactly what goes, and asks the person to type a word first
export function ConfirmDelete({
  trigger,
  title,
  lines,
  word,
  action,
  onConfirm,
}: {
  trigger: React.ReactNode;
  title: string;
  lines: string[];
  word: string;
  action: string;
  onConfirm: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = typed.trim().toLowerCase() === word.toLowerCase();
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        setOpen(o);
        if (!o) {
          setTyped("");
          setError(null);
        }
      }}
      trigger={trigger}
      title={title}
      description="This can't be undone."
    >
      <ul className="space-y-2 text-[16px] leading-[1.45]">
        {lines.map((l) => (
          <li key={l} className="flex gap-3">
            <span className="mt-[9px] size-2 shrink-0 rounded-full bg-stop/70" aria-hidden />
            {l}
          </li>
        ))}
      </ul>
      <label className="mt-6 block text-[15.5px]">
        Type <span className="font-semibold">{word}</span> to confirm
        <Input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} className="mt-2" autoComplete="off" />
      </label>
      {error && (
        <p role="alert" className="mt-2 text-[15px] text-stop">
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" size="lg" disabled={busy} onClick={() => setOpen(false)}>
          Keep it
        </Button>
        <Button
          variant="danger"
          size="lg"
          disabled={!ok || busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await onConfirm();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
              setBusy(false);
            }
          }}
        >
          {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
          {action}
        </Button>
      </div>
    </Sheet>
  );
}
