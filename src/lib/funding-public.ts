import "server-only";
import { admin } from "@/lib/supabase/admin";
import { every } from "@/lib/paging";
import { isPublic, twins, type PublicFunding } from "@/lib/funding-pages";

// what the public funding pages read from the catalog (lib/funding-pages has the rules and the words). Empty, never an
// error, until migration 0042 has run and the catalog is loaded

const LIST =
  "slug, name, category, sponsor, institution, provider_type, host_countries, levels, deadline, status, amount_min, amount_max, currency, amount_period, amount_note, full_funding, checked_at";

export interface FundingDetail extends PublicFunding {
  id: string;
  url: string | null;
  apply_url: string | null;
  source_url: string | null;
  description: string | null;
  eligibility: string | null;
  requirements: Record<string, unknown> | null;
  documents: string[] | null;
  covers: string[] | null;
  nationalities: string[] | null;
  fields: string[] | null;
  programmes: string[] | null;
  application_mode: string | null;
  opens_on: string | null;
  renewable: boolean | null;
  duration_months: number | null;
  awards_count: number | null;
  contact_emails: string[] | null;
  intl_eligible: boolean | null;
  review_state: string | null;
  funding_sources: { name: string; url: string; publisher: string | null } | null;
}

const DETAIL = `${LIST}, id, url, apply_url, source_url, description, eligibility, requirements, documents, covers, nationalities, fields, programmes, application_mode, opens_on, renewable, duration_months, awards_count, contact_emails, intl_eligible, review_state, funding_sources(name, url, publisher)`;

type Catalog = { rows: PublicFunding[]; spare: Map<string, string> };
async function load(): Promise<Catalog> {
  const rows = await every((a, b) =>
    admin()
      .from("funding_opportunities")
      .select(`${LIST}, url`)
      .eq("intl_eligible", true)
      .not("slug", "is", null)
      .in("review_state", ["auto_verified", "reviewed"])
      .or("status.is.null,status.neq.discontinued")
      .order("slug")
      .range(a, b),
  );
  const all = rows as unknown as (PublicFunding & { url: string | null })[];
  const spare = twins(all, new Date().toISOString().slice(0, 10));
  return { rows: all.filter((r) => !spare.has(r.slug)), spare };
}

// every public record, read once an hour per server (a few thousand rows). Nothing is kept while the catalog is
// missing or empty, so the pages appear as soon as it's loaded
let memo: { at: number; data: Promise<Catalog> } | null = null;
function catalog(): Promise<Catalog> {
  if (!memo || Date.now() - memo.at > 3_600_000) {
    const data = load().catch((): Catalog => ({ rows: [], spare: new Map() }));
    memo = { at: Date.now(), data };
    void data.then((c) => {
      if (!c.rows.length) memo = null;
    });
  }
  return memo.data;
}
export const publicFunding = async (): Promise<PublicFunding[]> => (await catalog()).rows;

// the page an award's spare copy should send people to, or null when this is the only one
export const keptSlug = async (slug: string): Promise<string | null> => (await catalog()).spare.get(slug) ?? null;

export async function fundingBySlug(slug: string): Promise<FundingDetail | null> {
  if (!/^[a-z0-9-]{3,200}$/.test(slug)) return null;
  const { data, error } = await admin().from("funding_opportunities").select(DETAIL).eq("slug", slug).maybeSingle();
  if (error || !data) return null;
  const r = data as unknown as FundingDetail;
  return isPublic(r) ? r : null;
}
