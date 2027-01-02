"use client";
import { useState } from "react";
import { useMounted } from "@/components/use-mounted";
import { useRouter } from "next/navigation";
import { CirclePause, CirclePlay, RotateCcw, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

async function post(url: string, body: Record<string, unknown>) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong");
  return json;
}

// the ripcord. one tap stops every agent; queued work is cancelled, agent emails go back to drafts.
export function StopButton({ paused }: { paused: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const go = async () => {
    setBusy(true);
    try {
      await post("/api/controls", paused ? { action: "resume" } : { action: "pause", scope: "all" });
      toast.success(paused ? "They're back at work" : "Paused. Nothing goes out until you wake them");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change it");
    }
    setBusy(false);
    router.refresh();
  };
  const Icon = paused ? CirclePlay : CirclePause;
  return (
    <Button onClick={go} disabled={busy} variant={paused ? "primary" : "secondary"}>
      <Icon className="size-[18px]" aria-hidden />
      {busy ? (paused ? "Waking them…" : "Pausing…") : paused ? "Wake them" : "Pause them"}
    </Button>
  );
}

export function CancelEmail({ id, sendAfter }: { id: string; sendAfter: string | null }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const mounted = useMounted();
  const mins = sendAfter && mounted ? Math.max(0, Math.ceil((Date.parse(sendAfter) - Date.now()) / 60_000)) : 0;
  return (
    <span className="flex flex-wrap items-center gap-3">
      <span className="text-[15px] text-muted">{!mounted ? "Sending soon" : mins ? `Sends in ${mins} min` : "Sending now"}</span>
      <Button
        size="sm"
        variant="secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await post(`/api/messages/${id}`, { action: "cancel" });
            toast.success("Email held back. It's a draft again.");
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Too late, it already went out");
          }
          setBusy(false);
          router.refresh();
        }}
      >
        <Undo2 className="size-4" aria-hidden />
        Hold it back
      </Button>
    </span>
  );
}

export function RetryRunner({ count }: { count: number }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  if (!count) return null;
  return (
    <Button
      variant="secondary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await post("/api/controls", { action: "retry_runner" });
          toast.success(`Trying ${r.queued} again`);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Couldn't retry");
        }
        setBusy(false);
        router.refresh();
      }}
    >
      <RotateCcw className="size-4" aria-hidden />
      {count === 1 ? "Try the stuck one again" : `Try all ${count} stuck again`}
    </Button>
  );
}
