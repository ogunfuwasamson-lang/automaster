import Link from "next/link";
import { ShowAll } from "@/components/library/show-all";
import { amountText, categoryText, countryName, deadlineText, fundingPath, levelText, type PublicFunding } from "@/lib/funding-pages";

// a list of awards on the public funding pages: the name and who offers it, the level and amount, and the deadline
export function FundingList({ rows, today, showCountry = true }: { rows: PublicFunding[]; today: string; showCountry?: boolean }) {
  if (!rows.length) return null;
  return (
    <ShowAll total={rows.length} noun="awards">
      <ul className="rows awards">
        {rows.map((r) => {
          const from = [r.sponsor || r.institution, showCountry && r.host_countries?.length ? r.host_countries.slice(0, 2).map(countryName).join(", ") : null].filter(Boolean);
          const kind = [categoryText(r.category), levelText(r.levels)].filter(Boolean);
          const amount = amountText(r);
          const due = deadlineText(r, today);
          return (
            <li key={r.slug}>
              <Link className="r" href={fundingPath(r.slug)}>
                <span className="n">
                  {r.name}
                  {from.length ? <small>{from.join(", ")}</small> : null}
                </span>
                <span>
                  {kind.join(", ")}
                  {amount ? <b>{amount}</b> : null}
                </span>
                <span>{due ? <>Deadline: {due}</> : "See the official page"}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </ShowAll>
  );
}
