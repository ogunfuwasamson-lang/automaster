"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";

// paste a school's email: the follow-up engine asks, then registers for the event, claims the waiver or fills the form, and
// puts dates in the calendar, exactly as for emails it reads from a connected Gmail
export function PasteEmail({ schools }: { schools: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [app, setApp] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !busy && setOpen(o)}
      thing="envelope"
      title="Add a school's email"
      description="An invitation, a fee waiver, a form to fill in. Your agents find what it asks for, and do it once you say yes."
      trigger={
        <Button variant="secondary">
          <Plus className="size-[18px]" aria-hidden /> Add an email
        </Button>
      }
    >
      <div className="space-y-4">
        {schools.length > 0 && (
          <Field label="Which school sent it?">
            <Select value={app} onChange={(e) => setApp(e.target.value)}>
              <option value="">Not sure, or another school</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="The email">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder="Copy the whole email, links included, and paste it here" />
        </Field>
        <Button
          size="lg"
          className="w-full md:w-auto"
          disabled={busy || text.trim().length < 20}
          onClick={async () => {
            setBusy(true);
            const r = await fetch("/api/followups/paste", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, applicationId: app || null }) });
            const j = (await r.json().catch(() => ({}))) as { found?: number; later?: boolean; error?: string };
            setBusy(false);
            if (!r.ok) return toast.error(j.error ?? "Couldn't read that email");
            toast.success(j.later ? "Kept. Your agents read it as soon as they can, and tell you what it asks for." : j.found ? `Your agents are on ${j.found === 1 ? "it" : `${j.found} things from it`}. Home shows what needs your yes.` : "Nothing in it to act on. Ask Ivyward AI if you think that's wrong.");
            setText("");
            setOpen(false);
            router.refresh();
          }}
        >
          {busy && <LoaderCircle className="size-[18px] animate-spin" aria-hidden />}
          Give it to my agents
        </Button>
      </div>
    </Sheet>
  );
}
