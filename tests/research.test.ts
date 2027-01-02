import { beforeEach, describe, expect, it, vi } from "vitest";

// a research run as a few short requests: how the looks are shared out, when it goes on, and what it costs to read

const S = vi.hoisted(() => ({ asked: [] as { system: string; prompt: string; tools: { name: string; max_uses: number }[] }[], answers: [] as (string | Error)[], saved: {} as Record<string, unknown>, tripped: 0 }));
vi.mock("@/lib/supabase/admin", () => ({
  admin: () => ({
    from: () => ({
      insert: () => ({ select: () => ({ single: async () => ({ data: { id: "run" }, error: null }) }) }),
      update: (row: Record<string, unknown>) => ({ eq: async () => ((S.saved = row), { error: null }) }),
    }),
  }),
}));
vi.mock("@/lib/llm", () => ({
  MODELS: { cheap: "claude-haiku-5-5" },
  cachedSystem: (text: string) => [{ type: "text", text }],
  llm: () => ({
    messages: {
      create: async (o: { system: { text: string }[]; messages: { content: string }[]; tools?: { name: string; max_uses: number }[] }) => {
        S.asked.push({ system: o.system[0].text, prompt: o.messages[0].content, tools: o.tools ?? [] });
        const a = S.answers.shift();
        if (a instanceof Error) throw a;
        return { content: [{ type: "text", text: a ?? "", citations: [{ url: `https://school.example/${S.asked.length}` }] }], stop_reason: "end_turn", usage: { input_tokens: 40_000, output_tokens: 1000, server_tool_use: { web_search_requests: 1 } } };
      },
    },
  }),
}));
vi.mock("@/lib/budget", () => ({ assertBudget: async () => {} }));
vi.mock("@/lib/lessons", () => ({ lessonsFor: async () => ({ text: "", ids: [] }) }));
vi.mock("@/lib/ai-health", () => ({ assertAiAvailable: async () => {}, tripAi: async () => void S.tripped++ }));

import { legs, research, stillMissing } from "@/lib/research";

const run = (maxSearches: number, maxFetches: number) => research({ userId: "u", agent: "recon", system: "you research.", prompt: "the MSc at Halden", maxSearches, maxFetches });

beforeEach(() => void Object.assign(S, { asked: [], answers: [], saved: {}, tripped: 0 }));

describe("the looks, shared out", () => {
  it("never lets one request take more than four looks or two pages, and loses none", () => {
    for (let s = 0; s <= 8; s++)
      for (let f = 0; f <= 6; f++) {
        const l = legs(s, f);
        expect(l.length).toBeGreaterThan(0);
        for (const x of l) {
          expect(x.fetches).toBeLessThanOrEqual(2);
          expect(x.searches + x.fetches).toBeLessThanOrEqual(4);
        }
        expect(l.reduce((n, x) => n + x.searches, 0), `${s} searches, ${f} pages`).toBe(s);
        expect(l.reduce((n, x) => n + x.fetches, 0), `${s} searches, ${f} pages`).toBe(f);
      }
    expect(legs(1, 4)).toEqual([{ searches: 1, fetches: 2 }, { searches: 0, fetches: 2 }]);
    expect(legs(2, 2)).toEqual([{ searches: 2, fetches: 2 }]);
  });
  it("reads the line that says what's missing, and takes it out of the answer", () => {
    expect(stillMissing("It closes on 3 March.\n\nSTILL MISSING: the English rule")).toEqual({ text: "It closes on 3 March.", missing: "the English rule" });
    expect(stillMissing("Fees: $20,000.\n**Still missing:** the closing date**")).toEqual({ text: "Fees: $20,000.", missing: "the closing date" });
    for (const t of ["All found.", "All found.\nSTILL MISSING: nothing", "All found.\nSTILL MISSING: none."]) expect(stillMissing(t)).toEqual({ text: "All found.", missing: null });
  });
});

describe("a run", () => {
  it("stops as soon as it has what it was asked for", async () => {
    S.answers = ["It closes on 3 March. Tuition is $20,000."];
    const r = await run(1, 4);
    expect(S.asked).toHaveLength(1);
    expect(S.asked[0].tools.map((t) => [t.name, t.max_uses])).toEqual([["web_search", 1], ["web_fetch", 2]]);
    expect(r).toMatchObject({ text: "It closes on 3 March. Tuition is $20,000.", searches: 1, sources: ["https://school.example/1"] });
  });
  it("goes on only for what's missing, from its notes and not from the pages", async () => {
    S.answers = ["It closes on 3 March.\nSTILL MISSING: the English rule", "IELTS 6.5, or a letter from a university that taught in English."];
    const r = await run(1, 4);
    expect(S.asked).toHaveLength(2);
    expect(S.asked[1].prompt).toContain("found so far");
    expect(S.asked[1].prompt).toContain("still missing: the English rule");
    expect(S.asked[1].tools.map((t) => t.name)).toEqual(["web_fetch"]);
    expect(S.asked[1].system).not.toContain("STILL MISSING"); // the last look isn't asked for another
    expect(r.text).toBe("It closes on 3 March.\n\nIELTS 6.5, or a letter from a university that taught in English.");
    expect(r.sources).toHaveLength(2);
    // each request is priced on its own: two of 40,000 tokens cost what Haiku asks under 100,000
    expect(S.saved).toMatchObject({ status: "done", input_tokens: 80_000, output: { requests: 2, biggest: 40_000, searches: 2 } });
    expect(Number(S.saved.cost_usd)).toBeCloseTo((80_000 * 0.1 + 2000 * 0.5) / 1e6 + 0.02, 5);
  });
  it("keeps what it found when a later look fails, and fails when the first one does", async () => {
    S.answers = ["It closes on 3 March.\nSTILL MISSING: the fee", new Error("credit balance is too low")];
    expect((await run(1, 4)).text).toBe("It closes on 3 March.");
    expect(S.tripped).toBe(1);
    S.answers = [new Error("overloaded")];
    await expect(run(1, 4)).rejects.toThrow("overloaded");
    expect(S.saved).toMatchObject({ status: "failed" });
  });
});
