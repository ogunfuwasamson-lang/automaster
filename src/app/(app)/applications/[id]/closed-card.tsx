"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarX2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Panel } from "@/components/ui/page";

// the round this application was for has closed (lib/deadline-check): one decision, before anything else on the page.
// move it to the programme's next start, or say the school still takes it
export function ClosedCard({ id, line, later, today }: { id: string; line: string; later: { date: string; start: string | null } | null; today: string }) {
  const [busy, setBusy] = useState(false);
  const [own, setOwn] = useState(false);
  const [date, setDate] = useState("");
  const router = useRouter();
  async function act(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    const res = await fetch(`/api/applications/${id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't save that");
    else toast.success(ok);
    setBusy(false);
    router.refresh();
  }
  return (
    <Panel tone="stop" className="space-y-4 p-5" id="closed">
      <div className="flex items-start gap-3">
        <CalendarX2 className="mt-0.5 size-5 shrink-0 text-stop" aria-hidden />
        <div>
          <h2 className="font-semibold">This round has closed</h2>
          <p className="mt-1 text-sm text-muted">
            {line} {later ? "You can move this application there, with everything already written." : "The school hasn't given a date for its next round yet. When it does, it shows here."}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-8">
        {later && (
          <Button disabled={busy} onClick={() => act({ action: "next_start" }, "Moved to the next start")}>
            Apply for {later.start ?? "the next start"}
          </Button>
        )}
        <Button variant="secondary" disabled={busy} onClick={() => setOwn(!own)} aria-expanded={own}>
          The school still takes applications
        </Button>
      </div>
      {own && (
        <form
          className="flex flex-wrap items-end gap-2 pl-8"
          onSubmit={(e) => {
            e.preventDefault();
            if (date) void act({ action: "still_open", date }, "Saved. Your agents work to this date now");
          }}
        >
          <Field label="The date the school gave you" className="min-w-52">
            <Input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Button type="submit" disabled={busy || !date} className="h-11">
            Use this date
          </Button>
        </form>
      )}
    </Panel>
  );
}
