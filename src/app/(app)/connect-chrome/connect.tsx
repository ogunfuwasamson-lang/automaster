"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Download, LoaderCircle, PlugZap } from "lucide-react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Panel, Section } from "@/components/ui/page";
import { NumberedSteps } from "@/components/ui/steps";
import { askExtension, useExtension } from "@/components/runner/use-extension";
import { EXTENSION_VERSION, olderThan } from "@/lib/extension";

// one-time setup: add the extension from the Chrome Web Store, and it connects to this account by itself as soon as
// this page sees it (the applicant came here to connect it; the button stays as a fallback)
export function ConnectChrome({ then, store = null }: { then: { id: string; school: string } | null; store?: string | null }) {
  const { ext, checked, refresh } = useExtension(2500);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function connect() {
    setBusy(true);
    const r = await fetch("/api/runner/token", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ label: "chrome" }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.token) {
      toast.error(j.error ?? "Couldn't connect");
      setBusy(false);
      return;
    }
    const res = await askExtension<{ ok?: boolean; error?: string }>("pair", { token: j.token }, 5000, "paired");
    if (!res || res.ok === false) {
      toast.error(res?.error ?? "Chrome didn't answer. Reload this page and try again");
      setBusy(false);
      return;
    }
    await refresh();
    toast.success("Chrome is connected");
    if (then) {
      await fetch(`/api/applications/${then.id}/runner`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "chrome" }) });
      await askExtension("run", { id: then.id });
      router.push(`/applications/${then.id}`);
    }
    setBusy(false);
  }

  // added it in the store's tab and came back: connect without a second click, once per visit
  const auto = useRef(false);
  useEffect(() => {
    if (!checked || !ext.installed || ext.paired || busy || auto.current) return;
    auto.current = true;
    void connect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked, ext.installed, ext.paired, busy]);

  const code = "rounded-[8px] bg-[var(--quiet)] px-1.5 py-0.5 text-[15px]";
  return (
    <div className="space-y-6">
      {/* the runner is a desktop Chrome extension: on a phone the two steps below can't be done */}
      <Panel tone="signal" className="p-5 md:hidden">
        <p className="text-[18px] font-[650]">You need a computer for this</p>
        <p className="mt-1 text-[16px] leading-[1.4]">It works in Chrome, Edge or Brave on a laptop or desktop. Everything else works on your phone.</p>
        <Button
          variant="secondary"
          className="mt-4"
          onClick={async () => {
            const url = window.location.href;
            if (navigator.share) await navigator.share({ title: "Add Ivyward to Chrome", url }).catch(() => {});
            else {
              await navigator.clipboard?.writeText(url).catch(() => {});
              toast.success("Link copied. Open it on your computer");
            }
          }}
        >
          <Copy className="size-[18px]" aria-hidden /> Send this page to my computer
        </Button>
      </Panel>
      {ext.installed && olderThan(ext.version) ? (
        <Panel className="p-5 text-[16px] leading-[1.45]">
          <p className="font-semibold">
            Version {EXTENSION_VERSION} is ready. You have {ext.version}.
          </p>
          {store ? (
            <p className="text-muted">Chrome updates it by itself within a few hours. To have it now, open chrome://extensions, switch on Developer mode and choose Update.</p>
          ) : (
            <p className="text-muted">Download it below and unzip it over the old folder, then open chrome://extensions and press the reload arrow on Ivyward. Your connection is kept.</p>
          )}
        </Panel>
      ) : null}
      <NumberedSteps
        steps={[
          {
            title: "Add Ivyward to Chrome",
            done: ext.installed,
            body: store ? (
              <>
                <p className="text-muted">It&apos;s free, and works in Chrome, Edge and Brave. Come back to this tab once it&apos;s added.</p>
                <ButtonLink href={store} external size="lg" variant={ext.installed ? "secondary" : "primary"}>
                  <Download className="size-[18px]" aria-hidden /> Add to Chrome
                </ButtonLink>
                {!ext.installed && checked ? <p className="text-[15px] text-muted">Added it already? Reload this page.</p> : null}
              </>
            ) : (
              <>
                <p className="text-muted">
                  Download it and unzip it. Open <code className={code}>chrome://extensions</code>, switch on Developer mode, choose Load unpacked, and pick the folder.
                </p>
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href="/ivyward-runner.zip" size="lg" variant={ext.installed ? "secondary" : "primary"}>
                    <Download className="size-[18px]" aria-hidden /> Download
                  </ButtonLink>
                  <Button size="lg" variant="secondary" onClick={() => navigator.clipboard.writeText("chrome://extensions").then(() => toast.success("Copied. Paste it into the address bar"), () => toast.error("Couldn't copy. Type chrome://extensions in the address bar"))}>
                    <Copy className="size-[18px]" aria-hidden /> Copy the address
                  </Button>
                </div>
                {!ext.installed && checked ? <p className="text-[15px] text-muted">Added it already? Reload this page.</p> : null}
              </>
            ),
          },
          {
            title: "Connect it to your account",
            done: ext.paired,
            body: ext.paired ? (
              <p className="text-muted">
                Connected{ext.version ? `, version ${ext.version}` : ""}. Keep Chrome open while a form is being filled in.{ext.running ? ` It's on ${ext.running.school} now: ${ext.running.phase}.` : ""}
              </p>
            ) : (
              <>
                <p className="text-muted">{ext.installed ? "It connects by itself. If nothing happens, press the button." : "It happens by itself once the first step is done."}</p>
                <Button size="lg" disabled={!ext.installed || busy} onClick={connect}>
                  {busy ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : <PlugZap className="size-[18px]" aria-hidden />} Connect
                </Button>
              </>
            ),
          },
        ]}
      />
      <Section title="What happens then">
        <ul className="max-w-[66ch] space-y-2.5 text-[16.5px] leading-[1.45]">
          {["Your agents fill the form in, in a tab at the back, with your answers and your papers.", "You see every answer as it goes in, and nothing is sent until you say so.", "\u201cI'm not a robot\u201d checks and payments wait for you.", "If Chrome is closed, nothing is lost. The work waits, and we email you."].map((x) => (
            <li key={x} className="flex gap-3">
              <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-muted" aria-hidden />
              {x}
            </li>
          ))}
        </ul>
      </Section>
      {ext.paired && (
        <ButtonLink href={then ? `/applications/${then.id}` : "/applications"} size="lg">
          {then ? `Back to ${then.school}` : "Back to your applications"}
        </ButtonLink>
      )}
    </div>
  );
}
