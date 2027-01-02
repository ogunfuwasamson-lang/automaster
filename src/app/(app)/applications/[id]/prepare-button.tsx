"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, RotateCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ActionIcon, actionRow, actionWords } from "@/components/ui/soft";

export function PrepareButton({ id, replan, busy, label, size = "md", row = false, className = "" }: { id: string; replan: boolean; busy: boolean; label?: string; size?: "sm" | "md" | "lg"; row?: boolean; className?: string }) {
  const [working, setWorking] = useState(false);
  const router = useRouter();
  const go = async () => {
    setWorking(true);
    const res = await fetch(`/api/applications/${id}/prepare`, { method: "POST" });
    if (!res.ok) toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't start");
    else toast.success(replan ? "Your agents are planning it again" : "Your agents are preparing this application");
    setWorking(false);
    if (res.ok && label) router.push(`/applications/${id}`);
    else router.refresh();
  };
  const off = busy || working;
  const words = busy ? "Planning…" : (label ?? (replan ? "Plan and write it again" : "Prepare my application"));
  if (row)
    return (
      <button type="button" className={actionRow} disabled={off} onClick={go}>
        <ActionIcon icon={off ? LoaderCircle : RotateCw} spin={off} />
        <span className={actionWords}>{words}</span>
      </button>
    );
  return (
    <Button size={size} className={className} variant={replan ? "secondary" : "primary"} disabled={off} onClick={go}>
      <Sparkles className="size-4" aria-hidden />
      {words}
    </Button>
  );
}
