import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// the docs say what the code is: a module, a path or a migration that changed without its doc fails here (CLAUDE.md)
const files = execSync("git ls-files -co --exclude-standard", { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim().split("\n");
const has = new Set(files);
const read = (f: string) => readFileSync(f, "utf8");
const map = read("docs/CODEBASE_MAP.md");

describe("the docs keep up with the code", () => {
  it("the codebase map mentions every file in src/lib and src/agents", () => {
    const missing = files.filter((f) => /^src\/(lib|agents)\/[^/]+\.tsx?$/.test(f)).filter((f) => !new RegExp(`(?<![\\w-])${f.split("/").pop()!.replace(/\.tsx?$/, "").replace(/[.]/g, "\\.")}\\.tsx?\\b`).test(map));
    expect(missing, "add these to docs/CODEBASE_MAP.md").toEqual([]);
  });

  it("the README and the map name the newest migration", () => {
    const newest = files.filter((f) => /^supabase\/migrations\/\d{4}_/.test(f)).map((f) => f.split("/").pop()!.slice(0, 4)).sort().pop()!;
    expect(read("README.md").includes(newest), `README.md should mention migration ${newest}`).toBe(true);
    expect(map.includes(newest), `docs/CODEBASE_MAP.md should mention migration ${newest}`).toBe(true);
  });

  it("every file a doc names exists", () => {
    const gone: string[] = [];
    for (const doc of ["README.md", "CLAUDE.md", "docs/CODEBASE_MAP.md", "docs/GMAIL_PUSH.md", "docs/security/INCIDENT_RESPONSE_PLAN.md", "deploy/agent37/README.md"]) {
      for (const [, name] of read(doc).matchAll(/`([\w@()[\]./-]+\/[\w@()[\]./-]+\.(?:tsx?|mjs|sql|ya?ml|sh|md))`/g)) {
        const p = name.replace(/^\//, "");
        if (![p, `src/${p}`, `src/app/${p}`].some((x) => has.has(x))) gone.push(`${doc}: ${name}`);
      }
    }
    expect(gone, "these files are named in a doc and don't exist").toEqual([]);
  });
});
