"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { BASICS, basicField } from "@/lib/form-basics";

const HINT: Record<string, string> = { date_of_birth: "As on your passport", phone: "With your country code, like +234 803 555 0100", address_line1: "House number and street", legal_first_name: "As on your passport" };
const NEEDED = new Set(BASICS.filter((b) => b.needed).map((b) => b.key));

// the details every school's form asks for on its first page, before the first signature (lib/form-basics). asked once:
// they're saved to the profile and fill every later form
export function BasicsStep({ ask, start }: { ask: string[]; start: Record<string, string> }) {
  const [v, setV] = useState<Record<string, string>>(start);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const ready = ask.every((k) => !NEEDED.has(k) || (v[k] ?? "").trim());
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/profile/basics", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ details: Object.fromEntries(ask.map((k) => [k, v[k] ?? ""])) }) });
    if (!res.ok) toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't save that");
    else toast.success("Saved. They fill in every form from now on");
    setBusy(false);
    router.refresh();
  }
  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl border border-line bg-background p-4">
      <div>
        <h3 className="text-[15px] font-semibold">First, what every school&apos;s form asks</h3>
        <p className="mt-0.5 text-[13px] text-muted">You enter these once. Without them the agents have to stop on the form and ask you.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {ask.map((k) => {
          const f = basicField(k);
          if (!f) return null;
          return (
            <Field key={k} label={NEEDED.has(k) ? f.label.replace(" (with country code)", "") : `${f.label} (optional)`} hint={HINT[k]}>
              {f.options ? (
                <Select value={v[k] ?? ""} onChange={(e) => setV({ ...v, [k]: e.target.value })}>
                  <option value="">Choose</option>
                  {f.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </Select>
              ) : (
                <Input
                  type={f.kind === "date" ? "date" : f.kind === "tel" ? "tel" : "text"}
                  autoComplete={{ legal_first_name: "given-name", legal_last_name: "family-name", phone: "tel", address_line1: "address-line1", city: "address-level2", country: "country-name", date_of_birth: "bday" }[k]}
                  value={v[k] ?? ""}
                  onChange={(e) => setV({ ...v, [k]: e.target.value })}
                  required={NEEDED.has(k)}
                />
              )}
            </Field>
          );
        })}
      </div>
      <Button type="submit" disabled={busy || !ready}>
        {busy ? "Saving…" : "Save these details"}
      </Button>
    </form>
  );
}
