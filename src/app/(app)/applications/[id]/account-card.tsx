"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Panel } from "@/components/ui/page";
import { ThingPic } from "@/components/ui/soft";
import { AccountSteps } from "./account-steps";
import type { Login } from "./login-card";

type Shown = { url: string; host: string; email: string; password: string; have: boolean };

// the account on the school's own site, made by the applicant while their essays are being written: the link, the email and a
// password that fits the site's rules. the agents sign in with it later (lib/open-door says when it's shown)
export function AccountCard({ id, site, url, email, confirm, page }: { id: string; site: string; url: string; email: string | null; confirm: string | null; page: string | null }) {
  const router = useRouter();
  const [login, setLogin] = useState<Login | null>(null);
  const [have, setHave] = useState(false);
  const [own, setOwn] = useState(false);
  const [mine, setMine] = useState({ login: email ?? "", password: "" });
  const [busy, setBusy] = useState(false);

  const call = async (body: Record<string, string>) => {
    const r = await fetch(`/api/applications/${id}/account`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? ((await r.json().catch(() => ({}))) as Partial<Shown> & { error?: string }) : {};
    if (r?.ok) return j;
    toast.error(j.error ?? "Couldn't do that. Try again");
    return null;
  };
  const show = async (action: "show" | "another"): Promise<Login | null> => {
    const a = await call({ action });
    if (!a?.email || !a.password) return null;
    const l = { host: a.host ?? "", email: a.email, password: a.password };
    setLogin(l);
    setHave(!!a.have);
    return l;
  };
  const copy = (text: string, what: string) => void navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied`), () => toast.error("Couldn't copy. Select it and copy instead"));
  async function done(body: Record<string, string>) {
    setBusy(true);
    const ok = await call(body);
    setBusy(false);
    if (!ok) return;
    toast.success("Good. Your agents sign in with it");
    router.refresh();
  }
  const quiet = "inline-flex min-h-11 items-center text-[15.5px] font-semibold underline decoration-current/30 underline-offset-4 hover:decoration-current disabled:opacity-50";

  return (
    <section id="account" aria-labelledby="account-h" className="scroll-mt-24">
      <Panel className="p-5 md:p-7" tone="signal">
        <div className="mb-5 flex items-start gap-4">
          <ThingPic thing="key" size={60} />
          <div className="min-w-0">
            <h2 id="account-h" className="font-serif text-[27px] leading-[1.08] md:text-[32px]">
              Make your {site} account
            </h2>
            <p className="mt-1.5 max-w-[46ch] text-[16px] leading-[1.42] text-muted">It takes two minutes. Your agents sign in with it and fill in the form, once you&apos;ve signed.</p>
          </div>
        </div>
        <AccountSteps
          school={site}
          signupUrl={url}
          email={email}
          login={login}
          reveal={() => show("show")}
          copy={copy}
          hasLogin
          under={
            <span className="block text-[15px] leading-[1.45] text-muted">
              {have ? "You have an account there already: sign in with this one." : confirm}{" "}
              {login && !have && (
                <button type="button" disabled={busy} onClick={() => void show("another").then((l) => l && toast.success("Here's another one, with letters and numbers only"))} className="font-semibold text-foreground underline decoration-current/30 underline-offset-4 hover:decoration-current">
                  Their site refused the password
                </button>
              )}
            </span>
          }
        />
        {own ? (
          <form
            className="mt-5 grid gap-4 border-t border-signal/20 pt-5 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void done({ action: "own", ...mine });
            }}
          >
            <Field label="The email or user ID you used">
              <Input required autoComplete="off" value={mine.login} onChange={(e) => setMine({ ...mine, login: e.target.value })} />
            </Field>
            <Field label="The password you chose">
              <Input required type="password" autoComplete="new-password" value={mine.password} onChange={(e) => setMine({ ...mine, password: e.target.value })} />
            </Field>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:col-span-2">
              <Button type="submit" size="lg" disabled={busy}>
                {busy ? "Saving…" : "Save it"}
              </Button>
              <button type="button" className={quiet} onClick={() => setOwn(false)}>
                Back
              </button>
              <span className="text-[15px] text-muted">It&apos;s kept encrypted. Only your agents use it, on this site.</span>
            </div>
          </form>
        ) : (
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-signal/20 pt-5">
            <Button size="lg" variant="signal" disabled={busy} onClick={() => void done({ action: "made" })} className="max-md:w-full">
              <Check className="size-[18px]" strokeWidth={2.5} aria-hidden />
              {busy ? "Saving…" : "I've made it"}
            </Button>
            <button type="button" className={quiet} onClick={() => setOwn(true)}>
              I used a password of my own
            </button>
            {page && (
              <a href={page} target="_blank" rel="noreferrer" className={quiet}>
                Not the right page? Start from the programme&apos;s
              </a>
            )}
          </div>
        )}
      </Panel>
    </section>
  );
}
