import { describe, it, expect } from "vitest";
import { pricingFor } from "@/lib/geo-pricing";
import { CREDIT_ROWS, FEATURED_QUESTIONS, countryName, costAnswer, homeFaq, homePrices } from "@/lib/home-page";
import { FAQ } from "@/lib/faq";

describe("homepage prices, by where the visitor is", () => {
  it("Nigeria sees naira: free at ₦0, 60 credits for ₦10,000", () => {
    const h = homePrices(pricingFor("NG"), "NG");
    expect(h.where).toBe("Nigeria");
    expect(h.free).toBe("₦0");
    expect(h.paid).toMatchObject({ title: "60 credits", price: "₦10,000", per: "for 30 days", note: "No subscription.", cta: "Start free" });
    expect(h.paid.items.at(-1)).toBe("5 applications and 10 checks");
  });

  it("elsewhere in Africa, the same plan in the local currency", () => {
    expect(homePrices(pricingFor("KE"), "KE")).toMatchObject({ where: "Kenya", free: "KSh 0", paid: { price: "KSh 960", title: "60 credits" } });
    expect(homePrices(pricingFor("GH"), "GH")).toMatchObject({ where: "Ghana", free: "GH₵0", paid: { price: "GH₵88" } });
  });

  it("African countries whose currency isn't collected see $7.60", () => {
    expect(homePrices(pricingFor("ZA"), "ZA")).toMatchObject({ where: "South Africa", free: "$0", paid: { price: "$7.60", title: "60 credits" } });
  });

  it("outside Africa: Pro at $20 a month", () => {
    const h = homePrices(pricingFor("GB"), "GB");
    expect(h.where).toBe("United Kingdom");
    expect(h.free).toBe("$0");
    expect(h.paid).toMatchObject({ title: "Pro", price: "$20", per: "a month", note: "Cancel any time.", cta: "Start free, upgrade later" });
    expect(h.paid.items.at(-1)).toBe("160 credits a month");
  });

  it("follows the monthly exchange-rate refresh", () => {
    expect(homePrices(pricingFor("KE", { KES: "1010.00" }), "KE").paid.price).toBe("KSh 1,010");
  });

  it("names countries, and nothing for a missing code", () => {
    expect(countryName("ng")).toBe("Nigeria");
    expect(countryName(null)).toBeNull();
    expect(countryName("")).toBeNull();
    expect(countryName("XX1")).toBeNull();
  });

  it("lists what credits pay for, with the move free", () => {
    expect(CREDIT_ROWS.map(([, c]) => c)).toEqual(["10", "1", "1", "Free"]);
  });
});

describe("homepage questions", () => {
  it("answers the cost question with the visitor's own price", () => {
    expect(costAnswer(pricingFor("NG"))).toContain("₦10,000 buys 60 credits that last 30 days");
    expect(costAnswer(pricingFor("US"))).toContain("Pro is $20 a month for 160 credits");
    expect(costAnswer(pricingFor("US"))).not.toContain("₦");
  });

  it("opens with the six featured questions and keeps every other one", () => {
    const { featured, more } = homeFaq(pricingFor("NG"));
    expect(featured.map(([q]) => q)).toEqual(FEATURED_QUESTIONS);
    expect(featured.length + more.length).toBe(FAQ.length);
    expect(featured.find(([q]) => q === "How much does Ivyward cost?")?.[1]).toContain("₦10,000");
    expect(new Set([...featured, ...more].map(([q]) => q)).size).toBe(FAQ.length);
  });
});
