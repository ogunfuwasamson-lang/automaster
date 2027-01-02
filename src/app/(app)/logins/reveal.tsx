"use client";
import { useEffect, useState } from "react";
import { Copy, Eye, EyeOff, Check } from "lucide-react";
import { toast } from "sonner";

const round = "grid size-11 shrink-0 place-items-center rounded-full bg-[var(--quiet)] transition-opacity hover:opacity-75 disabled:opacity-50";

// the password, fetched only when they ask to see or copy it. it hides itself after half a minute
export function Reveal({ id }: { id: string }) {
  const [pw, setPw] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(false), 30_000);
    return () => clearTimeout(t);
  }, [shown]);

  async function load(): Promise<string | null> {
    if (pw) return pw;
    setBusy(true);
    const res = await fetch(`/api/logins/${id}`, { method: "POST" });
    setBusy(false);
    if (!res.ok) {
      toast.error("Couldn't load the password");
      return null;
    }
    const j = await res.json();
    setPw(j.password);
    return j.password as string;
  }

  return (
    <div className="flex min-h-[62px] items-center gap-2 py-2">
      <div className="min-w-0 flex-1">
        <dt className="text-[15px] text-muted">Password</dt>
        <dd className={`truncate text-[16.5px] font-medium ${shown && pw ? "" : "tracking-[0.16em]"}`}>{shown && pw ? pw : "••••••••••"}</dd>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          if (shown) return setShown(false);
          if (await load()) setShown(true);
        }}
        className={round}
        aria-label={shown ? "Hide password" : "Show password"}
      >
        {shown ? <EyeOff className="size-[19px]" /> : <Eye className="size-[19px]" />}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          const p = await load();
          if (!p) return;
          // after a wait some browsers refuse the copy: show it, so they can select it
          if (!(await navigator.clipboard.writeText(p).then(() => true, () => false))) {
            setShown(true);
            return void toast.error("Couldn't copy. Select it and copy instead");
          }
          setCopied(true);
          toast.success("Password copied");
          setTimeout(() => setCopied(false), 1500);
        }}
        className={round}
        aria-label="Copy password"
      >
        {copied ? <Check className="size-[19px] text-go" /> : <Copy className="size-[19px]" />}
      </button>
    </div>
  );
}

export function CopyText({ text }: { text: string }) {
  return (
    <button type="button" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Copied"), () => toast.error("Couldn't copy. Select it and copy instead"))} className={round} aria-label={`Copy ${text}`}>
      <Copy className="size-[19px]" />
    </button>
  );
}
