// every application status a query names is one the database has. it refuses the whole request over one it doesn't: the
// phone apps' list of CVs asked for "enrolled" and was empty for everyone, without a word (25 dec 2026)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : /\.tsx?$/.test(f) ? [join(dir, f)] : []));
const sql = readFileSync("supabase/migrations/0001_init.sql", "utf8");
const words = (type: string) => new Set([...new RegExp(`create type ${type} as enum \\(([\\s\\S]*?)\\)`).exec(sql)![1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]));

// what one query on a table says about its status: .eq, .neq, .in, .not in
function named(text: string, table: string): { status: string; at: number }[] {
  const out: { status: string; at: number }[] = [];
  for (const m of text.matchAll(new RegExp(`\\.from\\("${table}"\\)`, "g"))) {
    // the calls chained on it, to where the statement (or the next table) begins
    const rest = text.slice(m.index! + m[0].length);
    const chain = rest.slice(0, Math.min(...[rest.search(/\.from\("/), rest.search(/;\s*\n/), 900].filter((n) => n >= 0)));
    for (const s of chain.matchAll(/\.(?:eq|neq)\("status", "([^"]+)"\)|\.in\("status", \[([^\]]*)\]|\.not\("status", "in", "\(([^)]*)\)"/g))
      for (const status of s[1] ? [s[1]] : s[2] ? [...s[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : (s[3] ?? "").split(",")) if (status.trim()) out.push({ status: status.trim(), at: text.slice(0, m.index!).split("\n").length });
  }
  return out;
}

describe("the statuses queries ask for", () => {
  for (const [table, type] of [["applications", "app_status"], ["jobs", "job_status"], ["messages", "message_status"], ["approvals", "approval_status"]] as const)
    it(`${table}: all of them exist`, () => {
      const real = words(type);
      expect(real.size).toBeGreaterThan(3);
      const all = files("src").flatMap((f) => named(readFileSync(f, "utf8"), table).map((x) => ({ ...x, f })));
      expect(all.length).toBeGreaterThan(5); // it does find them
      expect(all.filter((x) => !real.has(x.status)).map((x) => `${x.f}:${x.at} ${x.status}`)).toEqual([]);
    });
});
