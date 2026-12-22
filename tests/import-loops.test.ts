import { describe, expect, it } from "vitest";
import { globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

// two files that need each other to load can each see the other half-made. Types and `await import()` don't count: they
// aren't needed at load. There were none in Dec 2026; this keeps it that way
describe("imports", () => {
  it("never go round in a circle", () => {
    const files = globSync("src/**/*.{ts,tsx}").filter((f) => !f.endsWith(".d.ts"));
    const known = new Set(files);
    const find = (from: string, spec: string) => {
      const base = spec.startsWith("@/") ? join("src", spec.slice(2)) : spec.startsWith(".") ? join(dirname(from), spec) : null;
      return base && [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((p) => known.has(p));
    };
    const needs = new Map<string, string[]>();
    for (const f of files) {
      const out: string[] = [];
      for (const m of readFileSync(f, "utf8").matchAll(/^(?:import|export)\s+(type\s+)?([^;"]*?)\s*(?:from\s+)?"([^"]+)"/gm)) {
        const names = /^\{([^}]*)\}$/.exec(m[2].trim())?.[1].split(",").map((x) => x.trim()).filter(Boolean);
        if (m[1] || names?.every((n) => n.startsWith("type "))) continue;
        const to = find(f, m[3]);
        if (to) out.push(to);
      }
      needs.set(f, out);
    }
    expect([...needs.values()].flat().length).toBeGreaterThan(1500);
    const done = new Set<string>();
    const loops: string[] = [];
    const walk = (f: string, path: string[]) => {
      if (path.includes(f)) return void loops.push([...path.slice(path.indexOf(f)), f].join(" -> "));
      if (done.has(f)) return;
      for (const n of needs.get(f) ?? []) walk(n, [...path, f]);
      done.add(f);
    };
    for (const f of files) walk(f, []);
    expect(loops).toEqual([]);
  });
});
