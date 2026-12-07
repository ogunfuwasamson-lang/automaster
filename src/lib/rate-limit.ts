// a limit on how often one key (a network address, an email, a session and page) may do something: at most `max`
// times in `windowMs`. Kept in memory like the sign-in link limits (lib/link-limits): a restart only loosens them for a
// moment. For the public endpoints that write (review S4, dec 2026). Pure, so it's tested.
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private max: number,
    private windowMs: number,
  ) {}

  // true when allowed (and counted), false when over the limit
  take(key: string, now = Date.now()): boolean {
    const since = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > since);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    // keep the map from growing forever
    if (this.hits.size > 20_000) for (const [k, v] of this.hits) if (!v.some((t) => t > since)) this.hits.delete(k);
    return true;
  }
}
