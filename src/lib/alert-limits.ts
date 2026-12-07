// a sign-up form anyone can post to must not become a way to flood someone's inbox from our domain (review S2, dec
// 2026): an address that hasn't confirmed its deadline alerts gets at most one confirmation email a day and three in
// all. Until migration 0043 adds confirm_sends, the day limit alone holds. Pure, so it's tested.

export const CONFIRM_MAX = 3;
const DAY = 86_400_000;

type Row = { last_sent_at?: string | null; created_at?: string | null; confirm_sends?: number | null };

// may another confirmation email go to this address now? `last_sent_at` holds the last confirmation's time until the
// address confirms (rows from before this rule have only created_at)
export function mayConfirm(row: Row | null, now: number): boolean {
  if (!row) return true;
  const last = Date.parse(row.last_sent_at ?? row.created_at ?? "");
  if (Number.isFinite(last) && now - last < DAY) return false;
  return (row.confirm_sends ?? 0) < CONFIRM_MAX;
}
