"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button, ButtonLink } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { Look } from "@/lib/app/looks";
import { ART, cutOf } from "@/lib/look-art";

// the offers side by side (lib/offers), each with its cost after aid, its reply date and an Accept button. accepting
// is always the applicant's own choice (lib/policy decide.offer); turning the others down is offered after

export type OfferView = {
  id: string;
  school: string;
  programme: string;
  country: string | null;
  status: string;
  verified: boolean;
  netYearUsd: number | null;
  totalUsd: number | null;
  years: number;
  aidUsd: number;
  livingSource: "school" | "government" | null;
  replyDays: number | null;
  acceptBy: string | null;
  flags: string[];
  work: string;
  postStudy: string;
  postStudyUrl: string;
};

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const short = (s: string) => s.split(",")[0].replace(/\s*\([^)]*\)/g, "").trim();

// looks: each school's colour and landmark (lib/app/looks), by application
export function OfferCompare({ offers, cheapest, line, looks }: { offers: OfferView[]; cheapest: string | null; line: string; looks: Record<string, Look> }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const accepted = offers.find((o) => o.status === "accepted");

  async function act(id: string, action: "accept_offer" | "decline_offer" | "undo_offer", ok: string) {
    setBusy(id);
    const res = await fetch(`/api/applications/${id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) toast.error(json.error ?? "Couldn't save that");
    else toast.success(ok);
    setBusy(null);
    setAsking(null);
    router.refresh();
  }

  if (!offers.length) return null;
  const many = offers.length > 1;
  return (
    <div>
      {line && !accepted && many && <p className="mb-4 max-w-[66ch] text-[17px] leading-[1.45]">{line}</p>}
      <ul className={`grid gap-4 ${many ? "lg:grid-cols-2" : ""}`}>
        {offers.map((o) => {
          const look = looks[o.id] ?? "clocktower", art = ART[look], mine = o.status === "accepted", low = o.id === cheapest && many && !accepted;
          const facts: [string, string, string?][] = [
            ["A year, after aid", o.netYearUsd != null ? usd(o.netYearUsd) : "Being checked"],
            ["Aid they offered", o.aidUsd ? `${usd(o.aidUsd)} a year` : "None stated"],
            ["The whole programme", o.totalUsd != null ? usd(o.totalUsd) : "Being checked"],
            ["Answer by", o.acceptBy ? new Date(`${o.acceptBy}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }) : "Not stated", o.replyDays != null && o.replyDays <= 7 && o.status === "admitted" ? "text-signal" : ""],
          ];
          return (
            <li key={o.id} className="flex flex-col overflow-hidden rounded-[28px] bg-soft [--quiet:var(--surface)]">
              <div style={{ background: art.sky }} className={`relative isolate min-h-[164px] overflow-hidden px-6 pb-5 pt-5 ${art.light ? "text-[#14111c]" : "text-white"}`}>
                <img src={cutOf(look)} alt="" loading="lazy" decoding="async" className="pointer-events-none absolute -bottom-2 right-4 -z-10 h-[150px] w-auto max-w-[44%] object-contain object-right-bottom" />
                <div className="max-w-[62%]">
                  <h3 className="font-serif text-[27px] leading-[1.06]">{short(o.school)}</h3>
                  <p className="mt-1.5 text-[15.5px] leading-[1.35]">
                    {o.programme}
                    {o.country ? `, ${o.country}` : ""}
                  </p>
                  {(mine || low) && <span className="mt-3 inline-flex min-h-8 items-center rounded-full bg-white px-3.5 text-[14.5px] font-semibold text-[#14111c]">{mine ? "You're going here" : "Costs the least"}</span>}
                </div>
              </div>
              <div className="flex flex-1 flex-col p-5 md:p-6">
                <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
                  {facts.map(([k, v, tone]) => (
                    <div key={k}>
                      <dt className="text-[15px] leading-tight text-muted">{k}</dt>
                      <dd className={`mt-1 text-[18px] font-[650] leading-tight tabular ${tone ?? ""}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
                {o.flags.length > 0 && (
                  <ul className="mt-4 space-y-1.5">
                    {o.flags.map((f) => (
                      <li key={f} className="flex items-start gap-2.5 text-[16px] leading-[1.4]">
                        <CircleAlert className="mt-0.5 size-[19px] shrink-0 text-signal" aria-hidden />
                        {f}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-4 text-[15.5px] leading-[1.45] text-muted">
                  {o.work} {o.postStudy}{" "}
                  {o.postStudyUrl && (
                    <a href={o.postStudyUrl} target="_blank" rel="noreferrer" className="font-semibold text-foreground underline-offset-4 hover:underline">
                      Official page
                    </a>
                  )}
                  {o.livingSource === "government" ? " Living costs use the government's minimum until the school's own figure is found." : ""}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-5 empty:hidden">
                  {o.status === "admitted" && !accepted && o.verified && (
                    <Button size="lg" className="w-full sm:w-auto" onClick={() => setAsking(o.id)}>
                      Accept {short(o.school)}
                    </Button>
                  )}
                  {o.status === "admitted" && !o.verified && (
                    <ButtonLink href={`/applications/${o.id}#admission`} variant="secondary">
                      Confirm this yes first
                    </ButtonLink>
                  )}
                  {o.status === "admitted" && accepted && (
                    <Button variant="secondary" disabled={busy === o.id} onClick={() => act(o.id, "decline_offer", "Declined. Your agents wrote a polite email for you to send")}>
                      Say no, kindly
                    </Button>
                  )}
                  {mine && (
                    <Button variant="ghost" className="!px-0 hover:!bg-transparent" disabled={busy === o.id} onClick={() => act(o.id, "undo_offer", "Taken back. The offer is open again")}>
                      A mistake? Take it back
                    </Button>
                  )}
                </div>
              </div>
              <Sheet open={asking === o.id} onOpenChange={(x) => setAsking(x ? o.id : null)} thing="cap" title={`Accept ${short(o.school)}?`} description="Your agents start planning your move: the money, the visa and the flight.">
                <p className="rounded-[22px] bg-soft p-4 text-[16px] leading-[1.45]">
                  <span className="font-semibold">Accept on their own page too</span>
                  {o.acceptBy ? `, by ${new Date(`${o.acceptBy}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}` : ""}, with the deposit if they ask for one. Here it only tells your agents.
                </p>
                <div className="mt-5 grid gap-2">
                  <Button size="lg" disabled={busy === o.id} onClick={() => act(o.id, "accept_offer", `You're going to ${short(o.school)}`)}>
                    {busy === o.id ? "Accepting…" : `Accept ${short(o.school)}`}
                  </Button>
                  <Button size="lg" variant="ghost" onClick={() => setAsking(null)}>
                    Not yet
                  </Button>
                </div>
              </Sheet>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
