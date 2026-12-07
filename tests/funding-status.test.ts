import { describe, expect, it } from "vitest";
import { matchRank, statusLabel, storedStatus, studentStatusOf, tally } from "@/lib/funding-status";

// review P2: students mark where they are with each matched award, so wins can be counted
describe("funding tab: what a student says about a matched award", () => {
  it("stores each choice as the pipeline's own status and reads it back", () => {
    expect(storedStatus("applying", false)).toBe("preparing");
    expect(storedStatus("applied", false)).toBe("applied");
    expect(storedStatus("awarded", true)).toBe("awarded");
    expect(storedStatus("not_awarded", false)).toBe("lost");
    expect(storedStatus("not_for_me", false)).toBe("declined");
    for (const s of ["preparing", "applied", "awarded", "lost", "declined"]) expect(storedStatus(studentStatusOf(s)!, false)).toBe(s);
  });
  it("clears to matched, or back to applying when the agents are preparing it", () => {
    expect(storedStatus("undo", false)).toBe("identified");
    expect(storedStatus("undo", true)).toBe("preparing");
    expect(studentStatusOf("identified")).toBeNull();
    expect(statusLabel("identified")).toBe("Matched");
    expect(statusLabel("lost")).toBe("Not awarded");
  });
  it("counts what was applied for and won", () => {
    expect(
      tally([
        { status: "applied", amount_awarded_usd: null },
        { status: "awarded", amount_awarded_usd: 12000 },
        { status: "awarded", amount_awarded_usd: null },
        { status: "lost", amount_awarded_usd: null },
        { status: "preparing", amount_awarded_usd: null, applications: { status: "submitted" } }, // the agents sent it
        { status: "preparing", amount_awarded_usd: null, applications: { status: "preparing" } },
        { status: "declined", amount_awarded_usd: null },
      ]),
    ).toEqual({ applied: 5, awarded: 2, awardedUsd: 12000 });
  });
  it("orders open deadlines first, then settled awards, then the ones set aside", () => {
    const today = "2026-12-07";
    const rows = [
      { id: "aside", status: "declined", deadline: "2026-12-10", fit: "strong" },
      { id: "won", status: "awarded", deadline: null, fit: "strong" },
      { id: "nodate", status: "identified", deadline: null, fit: "strong" },
      { id: "passed", status: "identified", deadline: "2026-11-01", fit: "strong" },
      { id: "later", status: "identified", deadline: "2027-03-01", fit: "possible" },
      { id: "soon", status: "identified", deadline: "2026-12-20", fit: "long_shot" },
    ];
    expect([...rows].sort((a, b) => matchRank(a, today).localeCompare(matchRank(b, today))).map((r) => r.id)).toEqual(["soon", "later", "nodate", "passed", "won", "aside"]);
  });
});
