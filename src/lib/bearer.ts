// the phone apps have no cookies: they send the same Supabase session as "Authorization: Bearer <access token>".
// only something shaped like a JWT counts, so the Chrome extension's own keys (amr_...) never reach the sign-in
// check. pure, and safe on the edge (the middleware reads it too)
export function bearerOf(h: { get(name: string): string | null }): string | null {
  const m = /^Bearer\s+([\w-]+\.[\w-]+\.[\w-]+)$/i.exec((h.get("authorization") ?? "").trim());
  return m && m[1].length <= 8192 ? m[1] : null;
}
