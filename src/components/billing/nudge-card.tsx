"use client";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { bigOf } from "@/lib/look-art";

// the dashboard's ask to pay: one angle a day (lib/nudge-rules). "Not now" hides it for a few days (a cookie the
// server reads, so it stays hidden on every device the cookie is on, with nothing stored about it).
export function NudgeCard({ angle, headline, body, cta, kind, href }: { angle: string; headline: string; body: string; cta: string; kind: "pack" | "pro"; href?: string }) {
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <section className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-[28px] bg-soft p-5 [--quiet:var(--surface)] md:p-7" aria-label="Credits">
      <img src={bigOf("coins")} alt="" className="h-[72px] w-auto shrink-0 max-sm:hidden md:h-[92px]" />
      <div className="min-w-0 flex-1 basis-72">
        <p className="text-balance font-serif text-[24px] leading-[1.12] md:text-[28px]">{headline}</p>
        <p className="mt-1.5 max-w-[56ch] text-[16px] leading-[1.4] text-muted">{body}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {href ? (
          <ButtonLink href={href}>{cta}</ButtonLink>
        ) : (
          <Button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await fetch("/api/billing/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, back: "settings", from: angle }) });
                const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
                if (!r.ok || !j.url) throw new Error(j.error ?? "Couldn't open the payment page");
                window.location.assign(j.url);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Couldn't open the payment page");
                setBusy(false);
              }
            }}
          >
            {busy && <LoaderCircle className="size-[18px] animate-spin" aria-hidden />}
            {cta}
          </Button>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            document.cookie = `iw_nudge_snooze=${Date.now()}; path=/; max-age=${60 * 60 * 24 * 60}; samesite=lax`;
            setHidden(true);
          }}
        >
          Not now
        </Button>
      </div>
    </section>
  );
}
