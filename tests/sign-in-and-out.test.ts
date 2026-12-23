// opening a sign-in link doesn't use it up, nobody else can sign you out, and European visits leave no id behind
// (audit, 23 dec 2026)
import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const S = vi.hoisted(() => ({ verified: [] as string[], error: null as null | { message: string }, user: null as null | { id: string }, visits: [] as Record<string, unknown>[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ serverClient: async () => ({ auth: { verifyOtp: async (o: { token_hash: string }) => (S.verified.push(o.token_hash), { error: S.error }), getUser: async () => ({ data: { user: S.user } }) } }) }));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => ({ from: () => ({ insert: async (r: Record<string, unknown>) => void S.visits.push(r) }) }) }));
vi.mock("@/lib/referrals", () => ({ recordSignup: async () => {} }));
vi.mock("@/lib/creators", () => ({ CREATOR_COOKIE: "iv_c", VISITOR_COOKIE: "iv_vid", attributeSignup: async () => {} }));
process.env.TOKEN_ENCRYPTION_KEY ??= "07".repeat(32);

const confirm = await import("@/app/auth/confirm/route");
const signout = await import("@/app/auth/signout/route");
const visit = await import("@/app/api/public/visit/route");
const link = (q: string) => new NextRequest(`https://tryivyward.com/auth/confirm?${q}`);
beforeEach(() => void Object.assign(S, { verified: [], error: null, user: null, visits: [] }));

it("only opening the link leaves it usable; the page sends itself on", async () => {
  const res = await confirm.GET(link(`token_hash=abc&type=magiclink&next=/shortlist&x="><script>alert(1)</script>`));
  expect(S.verified).toEqual([]);
  const html = await res.text();
  expect(html).toContain('method="post"');
  expect(html).toContain("token_hash=abc&amp;type=magiclink&amp;next=/shortlist");
  expect(html).not.toContain("<script>alert");
  expect(res.headers.get("cache-control")).toBe("no-store");
});
it("signs in and goes on to the page they wanted", async () => {
  const res = await confirm.POST(link("token_hash=abc&type=magiclink&next=/shortlist"));
  expect(S.verified).toEqual(["abc"]);
  expect(res.status).toBe(303);
  expect(res.headers.get("location")).toBe("https://tryivyward.com/shortlist");
  expect((await confirm.POST(link("token_hash=abc&next=https://evil.example/x"))).headers.get("location")).toBe("https://tryivyward.com/dashboard");
});
it("says when a link is spent, unless they're already in", async () => {
  S.error = { message: "expired" };
  expect((await confirm.POST(link("token_hash=abc"))).headers.get("location")).toBe("https://tryivyward.com/login?error=link");
  S.user = { id: "u1" };
  expect((await confirm.POST(link("token_hash=abc&next=/move"))).headers.get("location")).toBe("https://tryivyward.com/move");
});
it("signs out only on a post", () => {
  expect(Object.keys(signout).filter((k) => /^(GET|HEAD|PUT|DELETE)$/.test(k))).toEqual([]);
});
it("counts a visit from Europe without putting anything in the browser", async () => {
  const beacon = (country: string, p: string, ip = "203.0.113.9") => visit.POST(new NextRequest("https://tryivyward.com/api/public/visit", { method: "POST", body: JSON.stringify({ p }), headers: { "user-agent": "Mozilla/5.0 (iPhone)", "cf-ipcountry": country, "cf-connecting-ip": ip } }));
  const [a, b, other] = [await beacon("DE", "/pricing"), await beacon("DE", "/guides"), await beacon("DE", "/pricing", "203.0.113.10")];
  for (const r of [a, b, other]) expect(r.headers.get("set-cookie")).toBeNull();
  expect(S.visits.map((v) => v.new_session)).toEqual([true, false, true]);
  expect(S.visits[0].visitor).toBe(S.visits[1].visitor);
  expect(S.visits[2].visitor).not.toBe(S.visits[0].visitor);
  expect(JSON.stringify(S.visits)).not.toContain("203.0.113");
  expect((await beacon("NG", "/pricing")).headers.get("set-cookie")).toContain("iv_vid=");
});
