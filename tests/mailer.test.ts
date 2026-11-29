import { describe, it, expect, vi, afterEach } from "vitest";
import { parseFrom, worthAnotherProvider, sendSystem } from "@/lib/mailer";

const env = { ...process.env };
afterEach(() => {
  process.env = { ...env };
  vi.unstubAllGlobals();
});

const reply = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body }) as unknown as Response;

describe("system email providers", () => {
  it("reads a From header", () => {
    expect(parseFrom("Ivyward <hello@tryivyward.com>")).toEqual({ name: "Ivyward", email: "hello@tryivyward.com" });
    expect(parseFrom("hello@tryivyward.com")).toEqual({ email: "hello@tryivyward.com" });
  });

  it("moves on for quota, rate limits and outages, not for a bad address", () => {
    expect(worthAnotherProvider(429, "daily_quota_exceeded")).toBe(true);
    expect(worthAnotherProvider(503)).toBe(true);
    expect(worthAnotherProvider(422, "validation_error Invalid `to` field")).toBe(false);
  });

  it("falls back to Brevo when Resend is over its daily quota", async () => {
    process.env.RESEND_API_KEY = "r";
    process.env.BREVO_API_KEY = "b";
    delete process.env.EMAIL_PROVIDER;
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(url);
      return url.includes("resend")
        ? reply(429, { name: "daily_quota_exceeded", message: "You have reached your daily email sending quota." })
        : reply(201, { messageId: "<m1@brevo>" });
    }));
    await expect(sendSystem({ to: "a@b.co", subject: "s", text: "t" })).resolves.toEqual({ id: "<m1@brevo>" });
    expect(calls).toEqual(["https://api.resend.com/emails", "https://api.brevo.com/v3/smtp/email"]);
  });

  it("doesn't retry a refusal every provider would give", async () => {
    process.env.RESEND_API_KEY = "r";
    process.env.BREVO_API_KEY = "b";
    const f = vi.fn(async () => reply(422, { name: "validation_error", message: "Invalid `to` field" }));
    vi.stubGlobal("fetch", f);
    await expect(sendSystem({ to: "bad", subject: "s", text: "t" })).rejects.toThrow(/resend: validation_error/);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("uses Brevo alone when it's the only key", async () => {
    delete process.env.RESEND_API_KEY;
    process.env.BREVO_API_KEY = "b";
    vi.stubGlobal("fetch", vi.fn(async () => reply(201, { messageId: "<m2@brevo>" })));
    await expect(sendSystem({ to: "a@b.co", subject: "s", text: "t" })).resolves.toEqual({ id: "<m2@brevo>" });
  });
});
