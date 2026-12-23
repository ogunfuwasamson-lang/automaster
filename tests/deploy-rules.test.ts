// what reaches the site: only code whose checks passed, built with a tool whose version we chose (audit, 23 dec 2026)
import { expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";

const deploy = readFileSync(".github/workflows/deploy-agent37.yml", "utf8");
it("deploys after CI has passed on main, never on the push itself", () => {
  const on = deploy.slice(deploy.indexOf("\non:"), deploy.indexOf("\nconcurrency:"));
  expect(on).toMatch(/workflow_run:\s+workflows: \[CI\]\s+types: \[completed\]\s+branches: \[main\]/);
  expect(on).not.toMatch(/^\s+push:/m);
  expect(deploy).toContain("github.event.workflow_run.conclusion == 'success'");
  expect(deploy).toContain("github.event.workflow_run.event == 'push'");
  expect(readFileSync(".github/workflows/ci.yml", "utf8")).toMatch(/^name: CI$/m);
});
it("runs no tool at whatever version is newest that day", () => {
  const scripts = readdirSync("deploy/agent37").filter((f) => /\.(sh|mjs)$|^Dockerfile$/.test(f));
  for (const f of scripts) for (const m of readFileSync(`deploy/agent37/${f}`, "utf8").matchAll(/npx (?:--yes|-y) (\S+)/g)) expect([f, m[1]]).toEqual([f, expect.stringMatching(/@\d+\.\d+\.\d+$/)]);
});
