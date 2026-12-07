import { describe, expect, it } from "vitest";
import { cleanFix, headline, nextRefresh, reviewReason, sectionOf, viewOf } from "@/app/admin/sections";

describe("admin: the console's map", () => {
  it("reads the view from the url, falling back to home", () => {
    expect(viewOf(undefined)).toBe("overview");
    expect(viewOf("costs")).toBe("costs");
    expect(viewOf("nonsense")).toBe("overview");
    expect(viewOf("user", "abc")).toBe("user");
    expect(viewOf("user")).toBe("users"); // a person's page needs an id
    expect(viewOf("search", undefined, "  ")).toBe("overview");
    expect(viewOf("search", undefined, "amara")).toBe("search");
  });

  it("puts each view in its section", () => {
    expect(sectionOf("overview")).toBe("home");
    expect(sectionOf("user")).toBe("people");
    expect(sectionOf("growth")).toBe("people");
    expect(sectionOf("portals")).toBe("applications");
    expect(sectionOf("credit")).toBe("money");
    expect(sectionOf("funding-review")).toBe("funding");
    expect(sectionOf("costs")).toBe("system");
    expect(sectionOf("search")).toBeNull();
  });
});

describe("admin: the home page's first line", () => {
  it("counts what's broken and what's waiting, in words", () => {
    expect(headline(3, 4)).toBe("Three things are broken. Four are waiting on you.");
    expect(headline(1, 1)).toBe("One thing is broken. One is waiting on you.");
    expect(headline(0, 2)).toBe("Nothing is broken. Two things are waiting on you.");
    expect(headline(2, 0)).toBe("Two things are broken. Nothing else is waiting on you.");
    expect(headline(0, 0)).toBe("Nothing is broken and nothing is waiting on you.");
    expect(headline(12, 0)).toBe("12 things are broken. Nothing else is waiting on you.");
  });
});

describe("admin: the catalog's quarterly re-collection", () => {
  it("is the next 3rd of January, April, July or October at 02:41 UTC", () => {
    expect(nextRefresh(new Date("2026-12-07T10:00:00Z")).toISOString()).toBe("2027-01-03T02:41:00.000Z");
    expect(nextRefresh(new Date("2027-01-03T02:40:00Z")).toISOString()).toBe("2027-01-03T02:41:00.000Z");
    expect(nextRefresh(new Date("2027-01-03T02:41:00Z")).toISOString()).toBe("2027-04-03T02:41:00.000Z");
    expect(nextRefresh(new Date("2027-10-05T00:00:00Z")).toISOString()).toBe("2028-01-03T02:41:00.000Z");
  });
});

describe("admin: fixing a catalog record", () => {
  it("keeps only the fields staff may change, with valid values", () => {
    expect(cleanFix({ deadline: "2027-02-15", amount_max: "16000", currency: "gbp", status: "open", intl_eligible: true, name: "changed", url: "https://x" })).toEqual({
      deadline: "2027-02-15",
      amount_max: 16000,
      currency: "GBP",
      status: "open",
      intl_eligible: true,
    });
    expect(cleanFix({ deadline: "15 Feb", amount_min: -5, currency: "pounds", status: "maybe", intl_eligible: "yes" })).toEqual({});
    expect(cleanFix({ deadline: "", amount_min: null, status: "" })).toEqual({ deadline: null, amount_min: null });
  });

  it("says why a record waits for a person", () => {
    expect(reviewReason("flagship", { review_note: "not found on the official page: 2,800 hours" })).toBe("not found on the official page: 2,800 hours");
    expect(reviewReason("campusfrance", { listing_ends: "2025-01-04" })).toBe("Its closing date (2025-01-04) is over a year old");
    expect(reviewReason("prodigy", {})).toBe("Its page shows no interest rate or course list");
    expect(reviewReason("daad", null)).toBe("The collector couldn't confirm every fact on its page");
    expect(reviewReason("daad", null, "the amount changed")).toBe("The recheck: the amount changed");
  });
});
