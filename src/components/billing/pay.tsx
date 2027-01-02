"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ThingPic } from "@/components/ui/soft";
import { CREDITS } from "@/lib/credit-prices";

async function go(body: Record<string, unknown>) {
  const r = await fetch("/api/billing/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!r.ok || !j.url) throw new Error(j.error ?? "Couldn't open the payment page");
  window.location.assign(j.url);
}

// buy a pack of credits (africa). from an application or request it goes in straight after paying.
export function BuyPack({ label, applicationId, messageId, back, size = "md", variant = "primary", className, children }: { label: string; applicationId?: string; messageId?: string; back?: "onboarding" | "settings" | "credits"; size?: "sm" | "md" | "lg"; variant?: "primary" | "secondary" | "accent"; className?: string; children?: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size={size}
      variant={variant}
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await go({ kind: "pack", ...(applicationId ? { applicationId } : {}), ...(messageId ? { messageId } : {}), ...(back ? { back } : {}) });
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Couldn't open the payment page");
          setBusy(false);
        }
      }}
    >
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children ?? `Buy ${label}`}
    </Button>
  );
}

// one application ready and waiting on payment (or on the monthly plan)
export function PayToSubmit({ applicationId, kind, label, school, highlight, note }: { applicationId: string; kind: "pack" | "submission" | "pro" | "limit"; label: string; school: string; highlight?: boolean; note?: string }) {
  const [busy, setBusy] = useState(false);
  const box = `flex flex-wrap items-center gap-x-6 gap-y-4 rounded-[26px] p-5 [--quiet:var(--surface)] md:p-6 ${highlight ? "bg-[color-mix(in_oklab,var(--signal)_10%,var(--background))]" : "bg-soft"}`;
  const title = "font-serif text-[25px] leading-[1.1]", text = "mt-1.5 max-w-[56ch] text-[15.5px] leading-[1.4] text-muted";
  if (kind === "limit")
    return (
      <section className={box}>
        <div className="min-w-0 flex-1 basis-64">
          <p className={title}>It goes in on the 1st</p>
          <p className={text}>{note ?? `This month's credits are used. Your agents send ${school} as soon as the new month's arrive.`}</p>
        </div>
      </section>
    );
  if (kind === "pack")
    return (
      <section className={box}>
        <div className="min-w-0 flex-1 basis-64">
          <p className={title}>Ready to send</p>
          <p className={text}>
            Your agents filled in every page. Sending it uses {CREDITS.application} credits: buy {label}, it goes in straight away, and the rest are there for your next ones.
          </p>
        </div>
        <BuyPack label={label} applicationId={applicationId} size="lg">
          Buy {label}
        </BuyPack>
      </section>
    );
  return (
    <section className={box}>
      <div className="min-w-0 flex-1 basis-64">
        <p className={title}>{kind === "submission" ? `Pay ${label} to send it` : "Subscribe to send it"}</p>
        <p className={text}>
          {kind === "submission"
            ? `Your agents prepare everything first. Once you pay, they send your ${school} application straight away.`
            : `Your free applications are used. Pro (${label}) covers ${school} and every other one. Cancel any time.`}
        </p>
      </div>
      <Button
        size="lg"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await go(kind === "submission" ? { kind, applicationId } : { kind });
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Couldn't open the payment page");
            setBusy(false);
          }
        }}
      >
        {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
        {kind === "submission" ? `Pay ${label}` : "Subscribe"}
      </Button>
    </section>
  );
}

// the credits page: what they can buy (a pack where packs are sold, Pro elsewhere), or the plan they're on
export function GetMore(p: { model: "pack" | "subscription"; label: string; bonus?: number; pro: boolean; until: string | null; cancelled: boolean; ready: boolean; back?: "settings" | "credits" }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  async function manage(action: "portal" | "cancel") {
    setBusy(action);
    const r = await fetch("/api/billing/manage", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
    const j = (await r.json().catch(() => ({}))) as { url?: string; error?: string };
    setBusy(null);
    if (!r.ok) return toast.error(j.error ?? "Couldn't do that");
    if (j.url) return window.location.assign(j.url);
    toast.success("Pro won't renew. It works until the end of the month you paid for");
    router.refresh();
  }
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  const price = p.label.replace(/ for \d+ credits$/, "").replace(/ a month$/, "");
  const offer = "flex flex-col rounded-[26px] bg-ink p-6 text-on-ink md:p-7";
  const pay = "mt-6 !bg-on-ink !text-ink hover:!opacity-90";
  return (
    <div>
      {p.pro ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-4 rounded-[26px] bg-soft p-5 [--quiet:var(--surface)] md:p-6">
          <ThingPic thing="medal" size={56} />
          <div className="min-w-0 flex-1 basis-44">
            <p className="text-[19px] font-[650] leading-tight">You&apos;re on Pro</p>
            <p className="mt-0.5 text-[16px] text-muted">{p.cancelled ? `Yours until ${p.until ? day(p.until) : "the end of the month"}` : `${CREDITS.pro} credits a month. Renews on ${p.until ? day(p.until) : "the 1st"}`}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={!!busy} onClick={() => manage("portal")}>
              Card and invoices
            </Button>
            {!p.cancelled && (
              <Button variant="ghost" disabled={!!busy} onClick={() => manage("cancel")}>
                Cancel Pro
              </Button>
            )}
          </div>
        </div>
      ) : p.model === "pack" ? (
        <div className={offer}>
          <div className="flex items-start justify-between gap-4">
            <p className="text-[22px] font-[650] leading-tight">{CREDITS.pack} credits</p>
            <p className="font-serif text-[30px] leading-none">{price}</p>
          </div>
          <p className="mt-1.5 text-[16px] leading-[1.4] opacity-75">Use them within {CREDITS.packDays} days.</p>
          {p.ready ? (
            <BuyPack label={p.label} back={p.back ?? "credits"} size="lg" className={pay}>
              Buy {CREDITS.pack} credits
            </BuyPack>
          ) : (
            <p className="mt-6 text-[16px]">Payments open shortly.</p>
          )}
        </div>
      ) : (
        <div className={offer}>
          <div className="flex items-start justify-between gap-4">
            <p className="text-[22px] font-[650] leading-tight">Pro</p>
            <p className="text-right">
              <span className="font-serif text-[30px] leading-none">{price}</span> <span className="text-[16px] opacity-75">a month</span>
            </p>
          </div>
          <p className="mt-1.5 text-[16px] leading-[1.4] opacity-75">{CREDITS.pro} credits each month. Cancel any time.</p>
          <Button
            size="lg"
            className={pay}
            disabled={!!busy || !p.ready}
            onClick={async () => {
              setBusy("pro");
              try {
                await go({ kind: "pro", back: p.back ?? "credits" });
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Couldn't open the payment page");
                setBusy(null);
              }
            }}
          >
            {busy === "pro" && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            {p.ready ? "Go Pro" : "Payments open shortly"}
          </Button>
        </div>
      )}
      {p.bonus ? <p className="mt-3 text-[16px] leading-[1.4] text-muted">You also have one free application from before credits. It pays for one you&apos;ve already signed.</p> : null}
    </div>
  );
}

