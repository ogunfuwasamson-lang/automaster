import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { LinkLimiter, cleanBack } from "@/lib/link-limits";

// the sign-in link without a working bot check (29 Nov 2026: Telegram's browser never ran Turnstile, so ~46 people
// from an ad never got a link)

const calls: { key: string; email: string; captchaToken?: string }[] = [];
let captchaFails = false;
vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, key: string) => ({
    auth: {
      signInWithOtp: async ({ email, options }: { email: string; options: { captchaToken?: string } }) => {
        calls.push({ key, email, captchaToken: options.captchaToken });
        if (key === "anon" && captchaFails) return { error: { message: "captcha protection: request disallowed (timeout-or-duplicate)" } };
        return { error: null };
      },
    },
  }),
}));

const env = { ...process.env };
beforeEach(() => {
  calls.length = 0;
  captchaFails = false;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
});
afterEach(() => {
  process.env = { ...env };
});

const post = async (body: unknown, ip = "196.189.1.1") => {
  const { POST } = await import("@/app/api/auth/email-link/route");
  const res = await POST(new NextRequest("https://tryivyward.com/api/auth/email-link", { method: "POST", body: JSON.stringify(body), headers: { "cf-connecting-ip": ip, "content-type": "application/json" } }));
  return { status: res.status, json: await res.json() };
};

describe("sending the sign-in link", () => {
  it("uses the bot check when the browser passed it", async () => {
    const r = await post({ email: "ada@example.com", captchaToken: "tok", back: "?next=/onboarding?level=masters" });
    expect(r.json).toMatchObject({ ok: true, via: "check" });
    expect(calls).toEqual([{ key: "anon", email: "ada@example.com", captchaToken: "tok" }]);
  });

  it("still sends the link when the check never ran (Telegram's browser)", async () => {
    const r = await post({ email: "Abebe@Example.com", captchaToken: null }, "196.189.2.2");
    expect(r.json).toMatchObject({ ok: true, via: "server" });
    expect(calls).toEqual([{ key: "service", email: "abebe@example.com", captchaToken: undefined }]);
  });

  it("falls back when the check's token expired", async () => {
    captchaFails = true;
    const r = await post({ email: "tigist@example.com", captchaToken: "old" }, "196.189.3.3");
    expect(r.json).toMatchObject({ ok: true, via: "server" });
    expect(calls.map((c) => c.key)).toEqual(["anon", "service"]);
  });

  it("sends nothing when the hidden field is filled in", async () => {
    const r = await post({ email: "bot@example.com", company: "Acme" });
    expect(r.json).toEqual({ ok: true });
    expect(calls).toEqual([]);
  });

  it("stops repeated links to one address without the check", async () => {
    for (let i = 0; i < 3; i++) expect((await post({ email: "same@example.com" }, `10.0.0.${i}`)).status).toBe(200);
    const r = await post({ email: "same@example.com" }, "10.0.0.9");
    expect(r.status).toBe(429);
    expect(r.json.code).toBe("rate");
  });
});

describe("limits for links without the check", () => {
  it("counts per network, per address and overall", () => {
    const l = new LinkLimiter({ perIp: 2, perEmail: 2, overallPerHour: 3 });
    const t = 1_000_000;
    expect(l.take("a", "x@e.co", t)).toBe("ok");
    expect(l.take("a", "y@e.co", t)).toBe("ok");
    expect(l.take("a", "z@e.co", t)).toBe("ip");
    expect(l.take("b", "x@e.co", t)).toBe("ok");
    expect(l.take("c", "x@e.co", t)).toBe("email");
    expect(l.take("d", "w@e.co", t)).toBe("overall");
    expect(l.take("a", "z@e.co", t + 61 * 60_000)).toBe("ok"); // the windows moved on
  });

  it("keeps only the landing's keys in the link", () => {
    expect(cleanBack("?next=/onboarding?level=masters&c=ada-k&v=AbCdEfGh123&evil=1")).toBe("?next=%2Fonboarding%3Flevel%3Dmasters&c=ada-k&v=AbCdEfGh123");
    expect(cleanBack("?next=//evil.com")).toBe("");
  });
});
