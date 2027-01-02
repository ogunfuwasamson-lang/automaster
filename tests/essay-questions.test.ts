// essays: what's asked before one is written, how long it waits for the answers, and what its check means (agents, step 2)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { afterCheck, cutSentences, essayIn, essayKey, FORMS, fromOf, PER_APPLICATION, PER_ESSAY, promptSaying, questionsFor, waitsFor, writeAt, type Checked } from "@/lib/essay-questions";

const ESSAYS = [{ id: "a", title: "Statement of purpose" }, { id: "b", title: "Leadership essay (300 words)" }];
const q = (ask: string, essay = "Statement of purpose") => ({ essay, ask });

describe("what to ask", () => {
  it("keeps each question with its essay, whatever the capitals", () => {
    expect(questionsFor([q("What made you choose water engineering?", "statement of purpose"), q("When did people last follow your lead, and what happened?", "Leadership essay")], ESSAYS)).toEqual([
      { artifactId: "a", ask: "What made you choose water engineering?" },
      { artifactId: "b", ask: "When did people last follow your lead, and what happened?" },
    ]);
    // one essay: every question is for it, and with two a question for neither is dropped
    expect(questionsFor([q("What made you choose water engineering?", "essay 1")], [ESSAYS[0]])).toHaveLength(1);
    expect(questionsFor([q("What made you choose water engineering?", "essay 1")], ESSAYS)).toEqual([]);
  });
  it("asks nothing twice, in other words either", () => {
    const before = ["What problem did you solve at the clinic, and what changed afterwards?"];
    expect(questionsFor([q("At the clinic, what problem did you solve and what changed afterwards?"), q("Which course here do you want most, and why?")], ESSAYS, before)).toEqual([{ artifactId: "a", ask: "Which course here do you want most, and why?" }]);
  });
  it("leaves private things for them to bring up", () => {
    for (const ask of ["How has your faith shaped your goals?", "Tell us about an illness in your family.", "Which political party do you support?", "Was your visa refused before, and why?"]) expect(questionsFor([q(ask)], ESSAYS), ask).toEqual([]);
  });
  it("sends a few, not a form", () => {
    const many = ["bridge", "market", "radio", "garden", "laptop", "harvest", "football", "library", "kitchen", "festival"].map((w, i) => q(`What did the ${w} project teach you about ${w}s?`, i % 2 ? "Statement of purpose" : "Leadership essay (300 words)"));
    const got = questionsFor(many, ESSAYS);
    expect(got).toHaveLength(PER_APPLICATION);
    expect(questionsFor(many.map((x) => ({ ...x, essay: "Statement of purpose" })), ESSAYS)).toHaveLength(PER_ESSAY);
    expect(questionsFor([q("Why?"), q(`What ${"really ".repeat(60)}happened?`)], ESSAYS)).toEqual([]);
  });
  it("knows which essay a kept question is for, and that a form's question is for none", () => {
    expect(essayIn(essayKey("a"))).toBe("a");
    for (const k of [null, undefined, "country_of_birth", "start_new_application"]) expect(essayIn(k)).toBeNull();
  });
});

describe("how long it waits", () => {
  const now = new Date("2027-01-02T09:00:00Z");
  it("gives three days, less as the closing date gets near, and none at the end", () => {
    expect([null, "2027-03-01", "2027-01-12", "2027-01-07", "2027-01-04", "2027-01-03", "2027-01-02"].map((d) => waitsFor(d, now))).toEqual([72, 72, 48, 24, 6, 0, 0]);
  });
  it("writes after the last answer, or half a day after some of them", () => {
    const planned = new Date("2027-01-05T09:00:00Z");
    expect(writeAt(planned, 0, null, now)).toEqual(now);
    expect(writeAt(planned, 2, "2027-03-01", now).toISOString()).toBe("2027-01-02T21:00:00.000Z");
    expect(writeAt(planned, 2, "2027-01-04", now).toISOString()).toBe("2027-01-02T11:00:00.000Z");
    // never later than it was going to be
    expect(writeAt(new Date("2027-01-02T10:00:00Z"), 1, null, now).toISOString()).toBe("2027-01-02T10:00:00.000Z");
  });
});

describe("a question for an essay, beside the ones schools' forms ask", () => {
  // an essay's answer is a story: in a box on a form it would be nonsense
  it("is never counted or read as a form's own", () => {
    expect(FORMS).toBe("field_type.is.null,field_type.neq.essay");
    for (const f of ["src/lib/runner.ts", "src/lib/portal-questions.ts"]) {
      const reads = readFileSync(f, "utf8").split("\n").filter((l) => /from\("portal_questions"\)\.select\(/.test(l) && !/\.eq\("id", id\)/.test(l));
      expect(reads.length, f).toBeGreaterThan(0);
      for (const l of reads) expect(l, f).toContain(".or(FORMS)");
    }
  });
});

describe("what a check means", () => {
  const c = (o: Partial<Checked> = {}): Checked => ({ passed: false, claims: 0, holes: 0, over: false, ask: false, ...o });
  const s = (o: Partial<Parameters<typeof afterCheck>[1]> = {}) => ({ round: 1, asked: 0, canWait: true, ...o });
  it("is ready when it's true and the checker would send it", () => {
    expect(afterCheck(c({ passed: true }), s())).toEqual({ next: "ready", isTrue: true, strong: true });
  });
  // whatever the round, and whatever the checker thought of it otherwise
  it("is never ready with something in it we can't match", () => {
    for (const round of [1, 2, 3, 4, 9]) for (const strict of [false, true]) for (const passed of [false, true]) for (const ask of [false, true]) for (const canWait of [false, true])
      for (const bad of [{ claims: 1 }, { holes: 1 }]) {
        const r = afterCheck(c({ ...bad, passed, ask }), s({ round, strict, canWait }));
        expect(r.next).not.toBe("ready");
        expect(r).toMatchObject({ isTrue: false, strong: false });
      }
    expect(afterCheck(c({ claims: 2 }), s()).next).toBe("again");
    expect(afterCheck(c({ claims: 2 }), s({ round: 2 })).next).toBe("strict");
    expect(afterCheck(c({ claims: 2 }), s({ round: 3, strict: true })).next).toBe("cut");
  });
  it("asks the student when something is missing, instead of writing the same thing again", () => {
    expect(afterCheck(c({ ask: true }), s()).next).toBe("ask");
    expect(afterCheck(c({ ask: true }), s({ asked: 1, round: 2 })).next).toBe("ask");
    expect(afterCheck(c({ ask: true }), s({ asked: 2, round: 3 })).next).toBe("again"); // twice is enough: one more draft
    expect(afterCheck(c({ ask: true }), s({ asked: 2, round: 4 })).next).toBe("ready"); // and then it's theirs
    expect(afterCheck(c({ ask: true }), s({ canWait: false })).next).toBe("again"); // the school closes tomorrow
  });
  it("rewrites once for what rewriting can fix, and then says it could be stronger", () => {
    expect(afterCheck(c(), s()).next).toBe("again");
    expect(afterCheck(c(), s({ round: 2 }))).toEqual({ next: "ready", isTrue: true, strong: false });
    expect(afterCheck(c(), s({ round: 3, strict: true }))).toEqual({ next: "ready", isTrue: true, strong: false });
  });
  it("gives one that's too long one more try", () => {
    expect(afterCheck(c({ passed: true, over: true }), s({ round: 2 })).next).toBe("again");
    expect(afterCheck(c({ passed: true, over: true }), s({ round: 3 }))).toEqual({ next: "ready", isTrue: true, strong: false });
  });
});

describe("taking out what we can't match", () => {
  const filler = "The course in hydrology is the reason I am applying here. I want to learn how rivers behave before they flood. After the degree I will go back to the water board and plan for the next one.";
  const text = `In 2021 the river reached our street. I led a team of 40 engineers that week. We moved the pumps before midnight.\n\nI won the national prize for it. ${filler} ${filler}`;
  it("cuts the sentence, and the paragraph when nothing is left of it", () => {
    const r = cutSentences(text, ["I led a team of 40 engineers that week."])!;
    expect(r.cut).toEqual(["I led a team of 40 engineers that week."]);
    expect(r.text.startsWith("In 2021 the river reached our street. We moved the pumps before midnight.\n\nI won")).toBe(true);
    expect(cutSentences(`I won the national prize for it.\n\n${filler} ${filler}`, ["I won the national prize for it."])!.text).toBe(`${filler} ${filler}`);
  });
  it("finds it in part of a sentence, or a few words off", () => {
    expect(cutSentences(text, ["“led a team of 40 engineers”"])!.cut).toEqual(["I led a team of 40 engineers that week."]);
    expect(cutSentences(text, ["I have led a team of forty engineers that same week"])!.cut).toEqual(["I led a team of 40 engineers that week."]);
  });
  it("leaves figures and short forms whole", () => {
    const t = `We cut the losses by 3.5 percent in a year. Dr. Bello at the U.N. office wrote about it. ${filler} ${filler}`;
    expect(cutSentences(t, ["We cut the losses by 3.5 percent in a year."])!.text.startsWith("Dr. Bello at the U.N. office wrote about it.")).toBe(true);
  });
  it("gives it back to the student when it can't find it, or when too little is left", () => {
    expect(cutSentences(text, ["My father built the first dam in the region."])).toBeNull();
    expect(cutSentences(text, [""])).toBeNull();
    expect(cutSentences("I led a team of 40. We won.", ["I led a team of 40."])).toBeNull();
  });
});

describe("the school's own question", () => {
  it("says when it isn't this year's, where the question is shown", () => {
    for (const from of ["this_year", "last_year", "none"] as const) expect(fromOf(promptSaying(from, "Why this programme?"))).toBe(from);
    expect(promptSaying("this_year", "Why this programme?")).toBe("Why this programme?");
    expect(promptSaying("last_year", "Why this programme?")).toBe("Last year's question. This year's isn't out yet. Why this programme?");
    expect(fromOf("no published prompt found: statement of purpose covering background, goals and fit")).toBe("none"); // as it was written until now
    expect(fromOf(null)).toBe("this_year");
  });
});
