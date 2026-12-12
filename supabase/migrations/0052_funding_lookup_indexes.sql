-- 12 Dec 2026: 156 lookups on funding_opportunities (318k rows, ~800 MB) hit the 8s statement timeout in 24h.
-- Each one read the whole table, because nothing indexed the column it filtered on. Postgres logs, by query:
--   82  public scholarship pages and sitemap: intl_eligible = true, slug not null, ordered by slug. The planner
--       walked the slug index across all 318k rows looking for the ~5.8k international ones.
--   48  recon agent and the applications page: funding for one programme (program_id = ..., or = any(...),
--       also nested under applications -> programs). No index on program_id, so a full scan each time.
--   26  admin review count: review_state = 'needs_review' and source_id not null. Full scan to count 274 rows.
-- In production apply each with CREATE INDEX CONCURRENTLY (no table lock), one statement at a time; kept here
-- without CONCURRENTLY (it can't run inside the transaction migrations use), so a rebuild has them.

-- only ~14k rows have intl_eligible set; "is not null" lets the planner use it for "intl_eligible = $1"
create index if not exists funding_opportunities_intl_slug
  on public.funding_opportunities (intl_eligible, slug)
  where intl_eligible is not null and slug is not null;

-- only ~2.4k rows are tied to a programme
create index if not exists funding_opportunities_program_id
  on public.funding_opportunities (program_id)
  where program_id is not null;

create index if not exists funding_opportunities_review_state
  on public.funding_opportunities (review_state)
  where source_id is not null;
