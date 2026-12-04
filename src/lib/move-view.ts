import type { OfferRow } from "@/lib/offers";
import type { OfferView } from "@/components/move/offer-compare";

// the offer comparison's rows as the page shows them (plain data for a client component)
export function offerViews(rows: OfferRow[]): OfferView[] {
  return rows.map((r) => ({
    id: r.id,
    school: r.school,
    programme: r.programme,
    country: r.country,
    status: r.status,
    verified: r.verified,
    netYearUsd: r.netYearUsd,
    totalUsd: r.totalUsd,
    years: r.years,
    aidUsd: r.aidUsd,
    livingSource: r.livingSource,
    replyDays: r.replyDays,
    acceptBy: r.acceptBy,
    flags: r.flags,
    work: r.dest.work,
    postStudy: r.dest.postStudy,
    postStudyUrl: r.dest.postStudyUrl,
  }));
}
