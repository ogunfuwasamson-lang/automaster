// review A6: a Chrome extension key nobody has used for 60 days stops working. A key can fetch the portal logins, inbox
// codes and fill-sheet answers, so one left on an old or shared computer shouldn't work forever; connecting the
// extension again makes a new one. Pure, so it's tested.
export const KEY_IDLE_DAYS = 60;

export function keyExpired(k: { created_at: string; last_used_at: string | null }, now = Date.now()): boolean {
  const last = Date.parse(k.last_used_at ?? k.created_at);
  return Number.isFinite(last) && now - last > KEY_IDLE_DAYS * 86_400_000;
}
