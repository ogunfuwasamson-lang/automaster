import { describe, expect, it } from "vitest";
import { DECK_MAX, NEXT_SET_AT, SETUP_PRIORITY, orderDeck, wantsNextSet } from "@/lib/card-deck";
import { CHAPTERS, chapterStates, phoneFromWhatsApp, withSetupAnswers } from "@/lib/profile-chapters";
import { PORTAL_DETAIL_FIELDS } from "@/lib/portal-fields";

// setup's question cards (founder, 10 dec 2026): sets of up to ten, the forms' most needed facts first
type C = { id: string | null; label: string };
const card = (id: string): C => ({ id, label: id });
const detail = (key: string, chapter = "basics") => ({ key, chapter, card: card(`d:${key}`) });

describe("the setup deck", () => {
  it("puts a school's waiting question first, then the forms' most needed facts, then match facts, then the rest", () => {
    const deck = orderDeck({
      portal: [card("8a6e0f0e-0000-4000-8000-000000000001")],
      sharpen: [card("s:budget")],
      details: [detail("title"), detail("criminal_history", "fineprint"), detail("legal_first_name"), detail("phone")],
    });
    expect(deck.map((c) => c.id)).toEqual(["8a6e0f0e-0000-4000-8000-000000000001", "d:legal_first_name", "d:phone", "d:criminal_history", "s:budget", "d:title"]);
  });

  it("holds at most ten cards, and never more than asked", () => {
    const many = Array.from({ length: 30 }, (_, k) => detail(`field_${k}`));
    expect(orderDeck({ portal: [], sharpen: [], details: many })).toHaveLength(DECK_MAX);
    expect(orderDeck({ portal: [], sharpen: [], details: many }, 4)).toHaveLength(4);
    expect(orderDeck({ portal: [], sharpen: [], details: many }, 50)).toHaveLength(DECK_MAX);
    expect(orderDeck({ portal: [], sharpen: [], details: many }, 0)).toHaveLength(0);
  });

  it("never asks the optional background questions, repeats a card or keeps one without an id", () => {
    const deck = orderDeck({ portal: [card("s:x"), { id: null, label: "?" }], sharpen: [card("s:x")], details: [detail("religion", "background"), detail("phone"), detail("phone")] });
    expect(deck.map((c) => c.id)).toEqual(["s:x", "d:phone"]);
  });

  it("leaves out cards already shown in an earlier set", () => {
    const deck = orderDeck({ portal: [], sharpen: [card("s:budget")], details: [detail("phone"), detail("city", "home")] }, DECK_MAX, new Set(["d:phone", "s:budget"]));
    expect(deck.map((c) => c.id)).toEqual(["d:city"]);
  });

  it("only names fields that exist and chapters that exist", () => {
    const keys = new Set(PORTAL_DETAIL_FIELDS.map((f) => f.key));
    for (const k of SETUP_PRIORITY) expect(keys.has(k), k).toBe(true);
    expect(CHAPTERS.some((c) => c.id === "background")).toBe(true);
  });

  it("moves on to the next set only after six or more of a full set are answered", () => {
    expect(NEXT_SET_AT).toBe(6);
    expect(wantsNextSet(6, 10)).toBe(true);
    expect(wantsNextSet(10, 10)).toBe(true);
    expect(wantsNextSet(5, 10)).toBe(false);
    // a short set means there were no more questions to ask
    expect(wantsNextSet(6, 7)).toBe(false);
  });
});

describe("what setup's first screen already answers", () => {
  const open = (d: Parameters<typeof chapterStates>[0]) => chapterStates(d, "masters").flatMap((c) => c.next.map((f) => f.key));

  it("doesn't ask a back-up subject of someone who gave two or more fields", () => {
    expect(open(withSetupAnswers({}, { fields: ["Finance"] }))).toContain("second_choice_field");
    const d = withSetupAnswers({}, { fields: ["Business", "Finance"] });
    expect(d.second_choice_field).toBe("Finance");
    expect(open(d)).not.toContain("second_choice_field");
  });

  it("keeps what they typed or skipped themselves", () => {
    expect(withSetupAnswers({ second_choice_field: "Economics" }, { fields: ["Business", "Finance"] }).second_choice_field).toBe("Economics");
    const skipped = { _skipped: ["second_choice_field"] } as unknown as Parameters<typeof withSetupAnswers>[0];
    expect(withSetupAnswers(skipped, { fields: ["Business", "Finance"] }).second_choice_field).toBeUndefined();
    expect(withSetupAnswers(null, null)).toEqual({});
  });
});

describe("the linked WhatsApp number as their phone", () => {
  it("is saved with its dialling code when they haven't given a phone", () => {
    expect(phoneFromWhatsApp({}, "2348031234567")).toBe("+2348031234567");
    expect(phoneFromWhatsApp(null, "+44 7700 900123")).toBe("+447700900123");
  });

  it("never replaces a phone they gave, or a 'doesn't apply', and ignores a number that can't be one", () => {
    expect(phoneFromWhatsApp({ phone: "+1 415 555 0100" }, "2348031234567")).toBeNull();
    expect(phoneFromWhatsApp({ _skipped: ["phone"] } as unknown as Parameters<typeof phoneFromWhatsApp>[0], "2348031234567")).toBeNull();
    expect(phoneFromWhatsApp({}, "12345")).toBeNull();
  });
});
