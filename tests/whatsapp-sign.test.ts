import { describe, it, expect } from "vitest";
import { isSignWord, pickNudge, signOfferText, TEMPLATES, TEMPLATE_DEFS } from "@/lib/whatsapp-rules";

describe("signing a written application in WhatsApp", () => {
  it("says what's in the PDF and what signing means, inside WhatsApp's button limit", () => {
    const t = signOfferText({ school: "University of Ghana", program: "MPhil Economics", pieces: 2, words: 1240, deadline: "2026-12-15", daysLeft: 15 });
    expect(t).toContain("Your University of Ghana application is written and fact-checked: 2 pieces, 1,240 words, in the PDF above.");
    expect(t).toContain("Deadline: 2026-12-15 (15 days left).");
    expect(t).toContain("*Sign* means it's your own work, every fact in it is true");
    expect(t.length).toBeLessThanOrEqual(1024);
    expect(t).not.toMatch(/[₦$]|admitted|guarantee/i);
  });

  it("leaves the deadline out when there isn't one", () => {
    expect(signOfferText({ school: "X", program: "Y", pieces: 1, words: 300, deadline: null, daysLeft: null })).not.toContain("Deadline");
  });

  it("knows a typed sign from a sentence", () => {
    for (const t of ["sign", "Sign it", "I sign.", "approve"]) expect(isSignWord(t)).toBe(true);
    for (const t of ["how do I sign?", "sign me up for Toronto", "design"]) expect(isSignWord(t)).toBe(false);
  });
});

describe("the shortlist template", () => {
  const listed = { apps: [1, 2, 3].map((n) => ({ id: `a${n}`, school: `School ${n}`, status: "shortlisted", deadline: null })), appDoc: null };
  it("goes out only once Meta has approved it", () => {
    expect(pickNudge(listed, null, "Abebe", "2026-11-30")).toBeNull();
    expect(pickNudge(listed, null, "Abebe", "2026-11-30", new Set([TEMPLATES.shortlist]))).toMatchObject({ key: "shortlist:3", template: "shortlist_ready", params: ["Abebe", "3"], path: null });
  });
  it("comes after anything waiting on them", () => {
    const both = { apps: [...listed.apps, { id: "r", school: "University of Ghana", status: "ready_for_review", deadline: null }], appDoc: null };
    expect(pickNudge(both, null, "Abebe", "2026-11-30", new Set([TEMPLATES.shortlist]))?.template).toBe(TEMPLATES.sign);
  });
  it("is defined with an example for each placeholder", () => {
    for (const t of TEMPLATE_DEFS) expect(t.example).toHaveLength((t.body.match(/\{\{\d\}\}/g) ?? []).length);
  });
});

describe("starting without a CV", () => {
  it("hears 'no cv' as the command", async () => {
    const { commandOf } = await import("@/lib/whatsapp-flow");
    for (const t of ["no cv", "No CV.", "I don't have a CV", "i do not have a resume", "I have no CV"]) expect(commandOf(t)).toBe("nocv");
    expect(commandOf("why do you need my cv?")).toBeNull();
  });
  it("offers questions instead of a CV on the dashboard card", async () => {
    const { todaysTask } = await import("@/lib/today");
    const t = todaysTask({ apps: [], hasCv: false, hasTranscript: false, basicsMissing: 0, gmail: false, story: null, nextChapter: null, appDoc: null, sharpenOpen: 0 });
    expect(t?.id).toBe("cv");
    expect(t?.alt?.label).toBe("No CV? Answer a few questions instead");
    expect(decodeURIComponent(t!.alt!.href)).toContain("I don't have a CV yet");
  });
});
