"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Laptop, LoaderCircle, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { bigOf } from "@/lib/look-art";
import { askExtension, useExtension } from "@/components/runner/use-extension";

// applications stopped because a portal refuses cloud browsers. the app finishes them on the phone; one click sends them
// all to the applicant's chrome instead
export function BlockedBanner({ count, appUrl = null }: { count: number; appUrl?: string | null }) {
  const { ext } = useExtension();
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  if (!count) return null;
  async function go() {
    if (!ext.paired) return router.push("/connect-chrome");
    setBusy(true);
    const r = await fetch("/api/runner/chrome-all", { method: "POST" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) toast.error(j.error ?? "Couldn't do that");
    else {
      await askExtension("kick");
      toast.success(`${j.ids?.length ?? 0} sent to your Chrome. It works through them one at a time`);
    }
    setBusy(false);
    router.refresh();
  }
  return (
    <div className="mb-6 flex flex-col gap-4 rounded-[26px] bg-[color-mix(in_oklab,var(--signal)_9%,var(--background))] p-5 [--quiet:var(--surface)] sm:flex-row sm:items-center md:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <img src={bigOf(appUrl ? "handset" : "laptop")} alt="" className="h-[64px] w-auto shrink-0" />
        <p className="min-w-0 text-[16px] leading-[1.4]">
          <span className="font-semibold">{count === 1 ? "One school's site only opens" : `${count} schools' sites only open`} in your own browser.</span>{" "}
          <span className="text-muted">{appUrl ? "The free Ivyward app finishes them on your phone, which these sites trust." : ext.paired ? "Your agents can finish them in your Chrome." : "Add Ivyward to Chrome, free, and your agents finish them there. About two minutes, on a computer."}</span>
        </p>
      </div>
      {appUrl ? (
        <ButtonLink href="/get-app" variant="signal">
          <Smartphone className="size-4" aria-hidden />
          Get the app
        </ButtonLink>
      ) : null}
      <Button variant={appUrl ? "secondary" : "signal"} className={appUrl ? "max-sm:hidden" : ""} disabled={busy} onClick={go}>
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Laptop className="size-4" aria-hidden />}
        {ext.paired ? "Finish them in my Chrome" : appUrl ? "Use Chrome instead" : "Add Ivyward to Chrome"}
      </Button>
    </div>
  );
}
