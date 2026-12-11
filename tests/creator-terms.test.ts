import { describe, expect, it } from "vitest";
import { checkDetails, describe as describeDetails } from "@/lib/payout-methods";
import { CODE, TERMS, cleanCode, dayKey, isBot, monthKey, monthStart, pilotEarnings, pilotProgress, platformOf, usd, weeksOf } from "@/lib/creator-terms";

describe("creator pay", () => {
  // the founder's pilot terms, 11 dec 2026 (supabase/migrations/0048 holds the same numbers)
  it("has the approved pilot numbers", () => {
    expect(TERMS).toMatchObject({ onboardUsd: 0.5, packUsd: 2, packWindowDays: 60, holdDays: 14, bonusUsd: 5, bonusAt: 25, onboardCapUsd: 100, minWithdrawal: 5 });
  });

  it("pays onboarding up to the cap, packs without one, and the bonus from 25", () => {
    expect(pilotEarnings(0, 0)).toBe(0);
    expect(pilotEarnings(24, 0)).toBe(12);
    expect(pilotEarnings(25, 0)).toBe(17.5);
    expect(pilotEarnings(25, 3)).toBe(23.5);
    // onboarding stops at $100 (200 students); packs keep paying
    expect(pilotEarnings(200, 0)).toBe(105);
    expect(pilotEarnings(450, 40)).toBe(185);
  });

  it("says how far a creator is from the bonus and the cap", () => {
    expect(pilotProgress(10)).toEqual({ toBonus: 15, bonusEarned: false, capAt: 200, toCap: 190, capped: false });
    expect(pilotProgress(25).bonusEarned).toBe(true);
    expect(pilotProgress(230)).toMatchObject({ toCap: 0, capped: true });
  });

  it("shows dollars, with cents only when there are some", () => {
    expect(usd(5)).toBe("$5");
    expect(usd(0.5)).toBe("$0.50");
    expect(usd(1234.5)).toBe("$1,234.50");
  });

  it("puts a sign-up in its Lagos month", () => {
    // 23:30 UTC on 30 November is 00:30 on 1 December in Lagos
    expect(monthKey("2026-11-30T23:30:00Z")).toBe("2026-12");
    expect(dayKey("2026-11-30T23:30:00Z")).toBe("2026-12-01");
    expect(monthStart("2026-12")).toBe("2026-11-30T23:00:00.000Z");
  });
});

describe("creator content", () => {
  it("splits a month into weeks", () => {
    const w = weeksOf("2026-11"); // 1 November 2026 is a Sunday: the stub joins the first full week
    expect(w[0]).toEqual({ from: "2026-11-01", to: "2026-11-08" });
    expect(w[w.length - 1].to).toBe("2026-11-30");
    expect(w.length).toBe(4);
    expect(weeksOf("2026-12")[0]).toEqual({ from: "2026-12-01", to: "2026-12-06" });
  });

  it("tells the platform from the address", () => {
    expect(platformOf("https://www.tiktok.com/@a/video/1")).toBe("TikTok");
    expect(platformOf("https://vm.tiktok.com/ZM123/")).toBe("TikTok");
    expect(platformOf("https://www.instagram.com/reel/abc/")).toBe("Instagram");
    expect(platformOf("https://youtu.be/abc")).toBe("YouTube");
    expect(platformOf("https://x.com/a/status/1")).toBe("X");
    expect(platformOf("https://example.com/v")).toBe("Other");
    expect(platformOf("javascript:alert(1)")).toBeNull();
    expect(platformOf("not a url")).toBeNull();
  });
});

describe("creator links and banks", () => {
  it("cleans a link code", () => {
    expect(cleanCode("Tolu on TikTok!")).toBe("tolu-on-tiktok");
    expect(CODE.test("tolu-on-tiktok")).toBe(true);
    expect(CODE.test("-bad")).toBe(false);
    expect(CODE.test("ab")).toBe(false);
  });

  it("leaves link previews out of visits", () => {
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot("WhatsApp/2.23")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 TikTok 32.0")).toBe(false);
  });
});

describe("payout details", () => {
  it("checks a Nigerian account and labels it", () => {
    const r = checkDetails("NGN", "bank", { bank_name: "Guaranty Trust Bank (GTBank)", account_number: "012 345 6789", account_name: "Tolu Adeyemi" });
    expect(r).toEqual({ currency: "NGN", method: "bank", account_name: "Tolu Adeyemi", label: "Guaranty Trust Bank (GTBank), ending 6789", details: { bank_name: "Guaranty Trust Bank (GTBank)", account_number: "0123456789", account_name: "Tolu Adeyemi" } });
    expect(checkDetails("NGN", "bank", { bank_name: "Kuda", account_number: "12345", account_name: "A B" })).toHaveProperty("error");
  });

  it("asks each currency for its own details", () => {
    expect(checkDetails("GHS", "mobile_money", { network: "MTN MoMo", phone: "024 123 4567", account_name: "Ama Mensah" })).toMatchObject({ currency: "GHS", label: "MTN MoMo, ending 4567" });
    expect(checkDetails("GBP", "bank", { account_name: "Jo Smith", bank_name: "Monzo", sort_code: "04-00-04", account_number: "12345678" })).toMatchObject({ details: { sort_code: "040004" } });
    expect(checkDetails("USD", "bank", { account_name: "Jo", bank_name: "Chase", routing_number: "12345678", account_number: "123456", account_type: "Checking" })).toHaveProperty("error");
    expect(checkDetails("EUR", "bank", { account_name: "Jo", bank_name: "N26", iban: "de89 3704 0044 0532 0130 00" })).toMatchObject({ label: "N26, ending 3000" });
  });

  it("takes any other currency by international transfer", () => {
    const r = checkDetails("OTHER", "swift", { currency: "xof", account_name: "Awa Diop", holder_address: "Dakar", bank_name: "Ecobank Senegal", swift: "ecocsndaxxx", account_number: "SN08SN0100152000048500003035", bank_country: "Senegal" });
    expect(r).toMatchObject({ currency: "XOF", method: "swift", label: "Ecobank Senegal, ending 3035" });
    expect(describeDetails("XOF", "swift", (r as { details: Record<string, string> }).details)[0]).toEqual(["Currency", "XOF"]);
  });
});
