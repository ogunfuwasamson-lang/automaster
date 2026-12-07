import { describe, expect, it } from "vitest";
import { fromRollup, type Rollup } from "@/app/admin/data";
import { journeys } from "@/lib/first-submission";

// review G4: the console's per-account numbers come from one row per account (migration 0046)
describe("console rollup", () => {
  const rows: Rollup[] = [
    {
      user_id: "a",
      firsts: { "profile.patched": "2026-12-01T09:00:00+00:00", "program.shortlisted": "2026-12-03T09:00:00+00:00" },
      last_active: "2026-12-06T09:00:00+00:00",
      last_sign_in: "2026-12-07T10:00:00+00:00",
      google_name: "Ada Obi",
      banned: false,
      docs: { cv: 2, transcript: 1 },
      credits: "7",
      held: 1,
    },
    { user_id: "b", firsts: null, last_active: null, last_sign_in: null, google_name: null, banned: true, docs: null, credits: null, held: null },
  ];
  it("gives the same shape the row-by-row reads did", () => {
    const r = fromRollup(rows);
    expect(r.steps).toEqual([
      { user_id: "a", action: "profile.patched", created_at: "2026-12-01T09:00:00+00:00" },
      { user_id: "a", action: "program.shortlisted", created_at: "2026-12-03T09:00:00+00:00" },
    ]);
    expect(r.last.get("a")).toBe("2026-12-06T09:00:00+00:00");
    expect(r.last.has("b")).toBe(false);
    expect(r.signin.out.get("a")).toBe("2026-12-07T10:00:00+00:00");
    expect([...r.signin.banned]).toEqual(["b"]);
    expect(r.signin.names.get("a")).toBe("Ada Obi");
    expect(r.docKinds.get("a")).toEqual({ cv: 2, transcript: 1 });
    expect(r.walletOf.get("a")).toBe(7);
    expect(r.heldOf.get("a")).toBe(1);
    expect(r.walletOf.has("b")).toBe(false);
  });
  it("feeds the milestone journey as events did", () => {
    const [j] = journeys([{ id: "a", email: "a@x", created_at: "2026-11-30T09:00:00+00:00" }], fromRollup(rows).steps);
    expect(j.at.profile).toBe("2026-12-01T09:00:00+00:00");
    expect(j.at.shortlist).toBe("2026-12-03T09:00:00+00:00");
    expect(j.reached).toBe("shortlist");
  });
});
