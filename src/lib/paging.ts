// supabase hands back at most 1,000 rows a request whatever .limit() says: page through, or a list stops at 1,000
// people and the rest are skipped without a word (review R3, dec 2026). pure: no server import, so it's tested

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

// every row a query matches, 1,000 at a time. the query needs an .order() on a unique column, or pages can overlap
export async function every<T>(page: (from: number, to: number) => Page<T>, cap = 200_000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < cap; from += 1000) {
    // a busy database drops the odd page: try it twice more before giving up (2 dec 2026)
    let { data, error } = await page(from, from + 999);
    for (let tries = 1; error && tries <= 2; tries++) {
      await new Promise((r) => setTimeout(r, 500 * tries));
      ({ data, error } = await page(from, from + 999));
    }
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// a long list of ids goes into the request's address (.in()): 200 at a time stays well under servers' address limits
// (about 7 KB of UUIDs), where 1,000 could fail outright (review R5)
export function chunks<T>(items: readonly T[], size = 200): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
