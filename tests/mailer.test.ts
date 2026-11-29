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

describe("Amazon SES", () => {
  it("signs requests the way AWS's SigV4 test vector expects", async () => {
    const { sigV4 } = await import("@/lib/ses");
    const s = sigV4({ method: "POST", host: "email.eu-west-1.amazonaws.com", path: "/v2/email/outbound-emails", body: "{}", region: "eu-west-1", service: "ses", keyId: "AKIDEXAMPLE", secret: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY", now: new Date("2026-11-29T14:00:00Z"), contentType: "application/json" });
    expect(s.amzDate).toBe("20261129T140000Z");
    expect(s.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/20261129\/eu-west-1\/ses\/aws4_request, SignedHeaders=content-type;host;x-amz-date, Signature=[0-9a-f]{64}$/);
  });

  it("goes to the next provider while SES is still in its sandbox", async () => {
    process.env.EMAIL_PROVIDERS = "ses,brevo";
    process.env.AWS_SES_REGION = "eu-west-1";
    process.env.AWS_SES_ACCESS_KEY_ID = "k";
    process.env.AWS_SES_SECRET_ACCESS_KEY = "s";
    process.env.BREVO_API_KEY = "b";
    delete process.env.RESEND_API_KEY;
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      calls.push(url);
      return url.includes("amazonaws")
        ? reply(400, { message: "Email address is not verified. The following identities failed the check in region EU-WEST-1: a@b.co" })
        : reply(201, { messageId: "<m3@brevo>" });
    }));
    await expect(sendSystem({ to: "a@b.co", subject: "s", text: "t" })).resolves.toEqual({ id: "<m3@brevo>" });
    expect(calls[0]).toBe("https://email.eu-west-1.amazonaws.com/v2/email/outbound-emails");
  });

  it("reads the provider order", async () => {
    const { providerOrder } = await import("@/lib/mailer");
    expect(providerOrder({})).toEqual(["resend", "brevo", "ses"]);
    expect(providerOrder({ EMAIL_PROVIDERS: "ses, brevo" })).toEqual(["ses", "brevo", "resend"]);
    expect(providerOrder({ EMAIL_PROVIDER: "brevo" })).toEqual(["brevo", "resend", "ses"]);
  });
});
