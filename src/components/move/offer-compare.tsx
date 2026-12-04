"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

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

export function OfferCompare({ offers, cheapest, line, compact = false }: { offers: OfferView[]; cheapest: string | null; line: string; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const accepted = offers.find((o) => o.status === "accepted");

  async function act(id: string, action: "accept_offer" | "decline_offer" | "undo_offer", ok: string) {
    setBusy(id);
    const res = await fetch(`/api/applications/${id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) toast.error(json.error ?? "Couldn't save that");
    else toast.success(ok);
    setBusy(null);
    setConfirm(null);
    router.refresh();
  }

  if (!offers.length) return null;
  return (
    <div className="space-y-3">
      {line && !accepted && <p className="text-[14px] text-muted">{line}</p>}
      <div className={`grid grid-cols-1 gap-3 ${offers.length > 1 && !compact ? "lg:grid-cols-2" : ""}`}>
        {offers.map((o) => (
          <article key={o.id} className={`rounded-2xl border bg-surface p-4 shadow-card ${o.status === "accepted" ? "border-go/40" : o.id === cheapest && offers.length > 1 ? "border-brand/30" : "border-line"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-serif text-[19px] leading-snug">{short(o.school)}</h3>
                <p className="truncate text-[13px] text-muted">
                  {o.programme}
                  {o.country ? `, ${o.country}` : ""}
                </p>
              </div>
              {o.status === "accepted" ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-go/10 px-2.5 py-1 text-[12px] font-bold text-go">
                  <Trophy className="size-3.5" aria-hidden /> Accepted
                </span>
              ) : o.id === cheapest && offers.length > 1 ? (
                <span className="shrink-0 rounded-full bg-brand/10 px-2.5 py-1 text-[12px] font-bold text-brand">Lowest cost</span>
              ) : null}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
              <div>
                <dt className="text-muted">A year after aid</dt>
                <dd className="font-semibold tabular">{o.netYearUsd != null ? `about ${usd(o.netYearUsd)}` : "being checked"}</dd>
              </div>
              <div>
                <dt className="text-muted">Whole programme</dt>
                <dd className="font-semibold tabular">{o.totalUsd != null ? `about ${usd(o.totalUsd)}` : "being checked"}</dd>
              </div>
              <div>
                <dt className="text-muted">Aid offered</dt>
                <dd className="tabular">{o.aidUsd ? `${usd(o.aidUsd)} a year` : "none stated"}</dd>
              </div>
              <div>
                <dt className="text-muted">Reply by</dt>
                <dd className={o.replyDays != null && o.replyDays <= 7 && o.status === "admitted" ? "font-semibold text-signal" : ""}>{o.acceptBy ? new Date(`${o.acceptBy}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "not stated"}</dd>
              </div>
            </dl>
            {!compact && (
              <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
                {o.work} {o.postStudy}{" "}
                {o.postStudyUrl && (
                  <a href={o.postStudyUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                    Official page
                  </a>
                )}
                {o.livingSource === "government" ? " Living costs use the government's minimum until the school's own figure is found." : ""}
              </p>
            )}
            {o.flags.length > 0 && (
              <ul className="mt-3 space-y-1">
                {o.flags.map((f) => (
                  <li key={f} className="flex items-start gap-1.5 text-[12.5px] text-signal">
                    <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {o.status === "admitted" && !accepted && o.verified && (
                confirm === o.id ? (
                  <>
                    <Button size="sm" variant="signal" disabled={busy === o.id} onClick={() => act(o.id, "accept_offer", `You're going to ${short(o.school)}`)}>
                      Yes, accept {short(o.school)}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                      Not yet
                    </Button>
                    <span className="basis-full text-[12px] text-muted">Accepting here records your choice in Ivyward. Accept on the school&apos;s own portal too, and pay any deposit there.</span>
                  </>
                ) : (
                  <Button size="sm" onClick={() => setConfirm(o.id)}>
                    Accept this offer
                  </Button>
                )
              )}
              {o.status === "admitted" && !o.verified && (
                <Link href={`/applications/${o.id}#admission`} className="text-[13px] font-medium underline underline-offset-4">
                  Confirm this admission first
                </Link>
              )}
              {o.status === "admitted" && accepted && (
                <Button size="sm" variant="secondary" disabled={busy === o.id} onClick={() => act(o.id, "decline_offer", "Declined. Your agents drafted a polite email for you to send.")}>
                  Decline it
                </Button>
              )}
              {o.status === "accepted" && !compact && (
                <button type="button" className="text-[12.5px] text-muted underline underline-offset-4 hover:text-foreground" disabled={busy === o.id} onClick={() => act(o.id, "undo_offer", "Taken back. The offer is open again.")}>
                  Accepted by mistake? Take it back
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
