import Link from "next/link";
import { amountText, categoryText, countryName, deadlineText, fundingPath, levelText, type PublicFunding } from "@/lib/funding-pages";

// a list of awards on the public funding pages: name, who offers it, level, amount and deadline
export function FundingList({ rows, today, showCountry = true }: { rows: PublicFunding[]; today: string; showCountry?: boolean }) {
  if (!rows.length) return null;
  return (
    <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line">
      {rows.map((r) => {
        const meta = [
          categoryText(r.category),
          r.sponsor || r.institution,
          showCountry && r.host_countries?.length ? r.host_countries.slice(0, 2).map(countryName).join(", ") : null,
          levelText(r.levels),
        ].filter(Boolean);
        const amount = amountText(r);
        const due = deadlineText(r, today);
        return (
          <li key={r.slug}>
            <Link href={fundingPath(r.slug)} className="block p-4 transition hover:bg-surface">
              <span className="block text-[15.5px] font-medium leading-snug">{r.name}</span>
              <span className="mt-1 block text-[13px] text-muted">{meta.join(" · ")}</span>
              {(amount || due) && (
                <span className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                  {amount && <span>{amount}</span>}
                  {due && <span className="text-muted">Deadline: {due}</span>}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
