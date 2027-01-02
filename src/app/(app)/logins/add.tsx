"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";

// save a login the applicant made themselves, or the new password of one that changed (fix)
export function AddLogin({ apps, fix }: { apps: { id: string; school: string; portal: string | null }[]; fix?: { app: string | null; portal: string; login: string } }) {
  const [open, setOpen] = useState(false);
  const [app, setApp] = useState(fix?.app ?? "");
  const [portal, setPortal] = useState(fix?.portal ?? "");
  const [login, setLogin] = useState(fix?.login ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      thing="key"
      title={fix ? "The new password" : "Add a login"}
      description={fix ? "The one saved here stopped working." : "For a site where you made the account yourself."}
      trigger={
        fix ? (
          <Button>Fix it</Button>
        ) : (
          <Button variant="secondary">
            <Plus className="size-[18px]" aria-hidden /> Add a login
          </Button>
        )
      }
    >
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const res = await fetch("/api/logins", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ application_id: app || null, portal, login, password }) });
          setBusy(false);
          if (!res.ok) return toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't save it");
          toast.success("Saved. Your agents sign in with it from now on");
          setOpen(false);
          setPassword("");
          router.refresh();
        }}
      >
        {!fix && (
          <>
            <Field label="Application">
              <Select
                value={app}
                onChange={(e) => {
                  setApp(e.target.value);
                  const a = apps.find((x) => x.id === e.target.value);
                  if (a?.portal && !portal) setPortal(a.portal);
                }}
              >
                <option value="">Not for one application</option>
                {apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.school}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="The site's address">
              <Input required value={portal} onChange={(e) => setPortal(e.target.value)} placeholder="apply.school.edu" />
            </Field>
          </>
        )}
        <Field label="Email or user ID">
          <Input required autoComplete="off" value={login} onChange={(e) => setLogin(e.target.value)} />
        </Field>
        <Field label="Password">
          <span className="relative block">
            <Input required type={show ? "text" : "password"} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-14" />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-1.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
            </button>
          </span>
        </Field>
        <Button type="submit" size="lg" disabled={busy} className="w-full">
          {busy ? "Saving…" : "Save"}
        </Button>
        <p className="text-center text-[15px] leading-[1.4] text-muted">It&apos;s kept encrypted. If a form was waiting for it, your agents start again right away.</p>
      </form>
    </Sheet>
  );
}
