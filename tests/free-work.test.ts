import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FREE_WORK } from "@/lib/free-work";

// work that goes on while the AI is stopped must not need it
describe("free work", () => {
  const source = (agent: string) => readFileSync(`src/agents/${agent}.ts`, "utf8");
  it("names tasks that exist", () => {
    for (const t of FREE_WORK) expect(source(t.split(".")[0]), t).toContain(`"${t}":`);
  });
  it("calls no model", () => {
    for (const t of FREE_WORK) {
      const s = source(t.split(".")[0]);
      const from = s.indexOf(`"${t}":`);
      // the task's own lines, up to the next task
      const next = s.slice(from + 5).search(/\n {2}"[a-z_]+\.[a-z_]+":/);
      const own = next < 0 ? s.slice(from) : s.slice(from, from + 5 + next);
      expect(own, t).not.toMatch(/runStructured|research\(|llm\(\)/);
    }
  });
});
