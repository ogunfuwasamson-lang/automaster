import { describe, it, expect } from "vitest";
import { z } from "zod";
import { repairEnums, thinkingFor } from "@/lib/llm";
import { isAccountError } from "@/lib/ai-health";
import { isBillingError } from "@/lib/jobs";

describe("repairEnums", () => {
  const schema = z.object({ items: z.array(z.object({ tier: z.enum(["reach", "target", "safety"]), region: z.enum(["us", "uk", "eu"]) })) });
  it("maps near-miss enum values the model writes onto the allowed ones", () => {
    const bad = { items: [{ tier: "Stretch", region: "USA" }, { tier: "safe", region: "united_kingdom" }] };
    const first = schema.safeParse(bad);
    expect(first.success).toBe(false);
    const fixed = repairEnums(bad, first.error!.issues as never);
    expect(schema.parse(fixed)).toEqual({ items: [{ tier: "reach", region: "us" }, { tier: "safety", region: "uk" }] });
  });
  it("leaves values it can't place, so the parse still fails honestly", () => {
    const bad = { items: [{ tier: "maybe", region: "mars" }] };
    const r = schema.safeParse(bad);
    expect(schema.safeParse(repairEnums(bad, r.error!.issues as never)).success).toBe(false);
  });
});

describe("account errors", () => {
  it("recognises the credit and key failures that should pause all AI work", () => {
    expect(isAccountError(new Error("400 Your credit balance is too low to access the Anthropic API"))).toBe(true);
    expect(isAccountError({ status: 401, message: "invalid x-api-key" })).toBe(true);
    expect(isAccountError(new Error("overloaded_error"))).toBe(false);
  });
  it("parks jobs while AI is paused", () => {
    expect(isBillingError("AI is paused until 12:30 (credit or key problem)")).toBe(true);
    expect(isBillingError("timeout")).toBe(false);
  });
});

describe("enum answers that are close but not exact", () => {
  const issue = (key: string, values: string[]) => [{ code: "invalid_value", path: [key], values }];
  const tiers = ["reach", "target", "safety", "unknown"];
  it("takes the first allowed value named in a longer answer", () => {
    expect(repairEnums({ tier: "reach/target" }, issue("tier", tiers))).toEqual({ tier: "reach" });
    expect(repairEnums({ tier: "Target to reach" }, issue("tier", tiers))).toEqual({ tier: "target" });
    expect(repairEnums({ tier: "Safety (likely admit)" }, issue("tier", tiers))).toEqual({ tier: "safety" });
  });
  it("says it does not know, rather than failing the research", () => {
    expect(repairEnums({ tier: "not stated" }, issue("tier", tiers))).toEqual({ tier: "unknown" });
    expect(repairEnums({ tier: "n/a" }, issue("tier", tiers))).toEqual({ tier: "unknown" });
  });
  it("leaves fields with no safe default alone", () => {
    expect(repairEnums({ kind: "banana" }, issue("kind", ["merit_scholarship", "fellowship"]))).toEqual({ kind: "banana" });
  });
});

describe("a region the list doesn't have", () => {
  const regions = ["us", "canada", "uk", "europe", "asia", "australia_nz", "middle_east", "africa", "latin_america"];
  const issue = [{ code: "invalid_value", path: ["region"], values: regions }];
  it("takes it from the school's country (29 nov 2026: Bilkent's research failed on it)", () => {
    expect(repairEnums({ country: "Turkey", region: "eurasia" }, issue)).toMatchObject({ region: "europe" });
    expect(repairEnums({ country: "Türkiye", region: "" }, issue)).toMatchObject({ region: "europe" });
    expect(repairEnums({ country: "", region: "Turkey" }, issue)).toMatchObject({ region: "europe" });
  });
  it("still fails when neither says where it is", () => {
    expect(repairEnums({ country: "Atlantis", region: "mars" }, issue)).toMatchObject({ region: "mars" });
  });
});

describe("the thinking setting per model", () => {
  it("never sends opus the setting it refuses", () => {
    expect(thinkingFor("claude-opus-5-5", undefined)).toEqual({});
    expect(thinkingFor("claude-opus-5-5", "high")).toEqual({ thinking: { type: "adaptive" } });
    expect(thinkingFor("claude-sonnet-5-5", undefined)).toEqual({ thinking: { type: "between_tools" } });
    expect(thinkingFor("claude-haiku-5-5", "high")).toEqual({});
  });
});
