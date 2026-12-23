import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { blockedIn, countryFrom, SETUP } from "@/lib/setup-steps";

const S = vi.hoisted(() => ({ events: [] as { action: string; context?: { reason?: string } }[], state: { status: "off" } as Record<string, unknown> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/events", () => ({ logEvent: async (e: { action: string }) => (S.events.push(e), "e") }));
vi.mock("@/lib/whatsapp-server", () => ({ whatsappState: async () => S.state, connectByMessage: async () => ({ ok: true }), turnOn: async () => S.state, turnOff: async () => S.state }));

// founder, 23 dec 2026: linking WhatsApp in setup can be skipped (it was required from 26 nov)
describe("WhatsApp in web setup can be skipped", () => {
  const skip = async (country = "NG") => {
    const { POST } = await import("@/app/api/whatsapp/route");
    S.events = [];
    const res = await POST(new Request("https://x/api/whatsapp", { method: "POST", headers: { "cf-ipcountry": country }, body: JSON.stringify({ action: "email_instead" }) }) as never);
    return { status: res.status, reason: S.events[0]?.context?.reason };
  };
  it("by anyone, before typing a number, and says why in the record", async () => {
    S.state = { status: "off" };
    expect(await skip()).toEqual({ status: 200, reason: "skipped" });
    expect(await skip("CN")).toEqual({ status: 200, reason: "blocked" });
    S.state = { status: "pending", sent: { to: "x", at: "y", failed: "WhatsApp couldn't reach it" } };
    expect(await skip()).toEqual({ status: 200, reason: "not_reached" });
  });
  it("and nothing in the app sends anyone back to the step", () => {
    const layout = readFileSync("src/app/(app)/layout.tsx", "utf8");
    expect(layout.match(/redirect\([^)]*\)/g)).toEqual(['redirect("/login")']);
    const wizard = readFileSync("src/app/onboarding/wizard.tsx", "utf8");
    expect(wizard).toContain("Skip for now");
    expect(wizard).not.toMatch(/can't skip|preventDefault\(\);\s+setStep/);
  });
  it("comes after the matches and before Gmail", () => {
    expect(SETUP.matches).toBeLessThan(SETUP.whatsapp);
    expect(SETUP.whatsapp).toBeLessThan(SETUP.connect);
  });
});

describe("where WhatsApp is blocked", () => {
  it("names the country, and leaves out places that only restrict calls", () => {
    expect(blockedIn("CN")).toBe("China");
    expect(blockedIn("ru")).toBe("Russia");
    expect(blockedIn("AE")).toBeNull();
    expect(blockedIn("IR")).toBeNull();
    expect(countryFrom(new Headers({ "cf-ipcountry": "tm" }))).toBe("TM");
    expect(countryFrom(new Headers())).toBeNull();
  });
});
