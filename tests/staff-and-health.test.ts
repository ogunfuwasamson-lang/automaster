import { beforeEach, describe, expect, it, vi } from "vitest";
import { globSync, readFileSync } from "node:fs";
import { NextResponse } from "next/server";
import { workerAlive } from "@/lib/worker-schedule";
import { cspHeader } from "@/lib/csp";

const user = vi.fn();
const row = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ requireUser: () => user() }));
const q = { select: () => q, eq: () => q, abortSignal: () => q, maybeSingle: () => row() };
vi.mock("@/lib/supabase/admin", () => ({ admin: () => ({ from: () => q }) }));
const { requireStaff } = await import("@/lib/staff");

describe("the staff check", () => {
  beforeEach(() => {
    user.mockReset();
    row.mockReset();
  });
  const status = async () => {
    const r = await requireStaff();
    return r instanceof NextResponse ? r.status : r;
  };
  it("turns away visitors and applicants, and lets staff through", async () => {
    user.mockResolvedValue(null);
    expect(await status()).toBe(401);
    user.mockResolvedValue({ user: { id: "u" } });
    row.mockResolvedValue({ data: { is_admin: false } });
    expect(await status()).toBe(404);
    row.mockResolvedValue({ data: null });
    expect(await status()).toBe(404);
    row.mockResolvedValue({ data: { is_admin: true, email: "a@b.c", full_name: "A" } });
    expect(await status()).toMatchObject({ user: { id: "u" }, me: { email: "a@b.c", full_name: "A" } });
  });
  it("stands in front of every handler of every staff route", () => {
    const files = globSync("src/app/api/admin/**/route.ts");
    expect(files.length).toBeGreaterThanOrEqual(15);
    for (const f of files) {
      const s = readFileSync(f, "utf8");
      const handlers = s.split(/export async function (?=GET|POST|PUT|PATCH|DELETE)/).slice(1);
      expect(handlers.length, f).toBeGreaterThan(0);
      for (const h of handlers) {
        const at = h.indexOf("await requireStaff()");
        expect(at, `${f} ${h.slice(0, 6)}`).toBeGreaterThan(0);
        expect(h.slice(at, at + 160), f).toMatch(/instanceof NextResponse\) return/);
        // nothing is read or changed before it
        expect(h.slice(0, at), f).not.toMatch(/admin\(\)|\.from\(/);
      }
    }
  });
});

describe("is Ivyward up?", () => {
  it("knows when the every-minute worker has stopped", () => {
    const now = new Date("2026-12-22T09:05:00Z");
    expect(workerAlive("2026-12-22T08:1", now)).toBe(true);
    expect(workerAlive("2026-12-22T07:1", now)).toBe(false);
    expect(workerAlive(null, now)).toBe(false);
    expect(workerAlive("nonsense", now)).toBe(false);
  });
  it("answers 503 when the database doesn't", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:9");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "x");
    row.mockResolvedValue({ data: null, error: { message: "down" } });
    const { GET } = await import("@/app/api/health/route");
    const r = await GET();
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ ok: false, database: false });
    vi.unstubAllEnvs();
  });
});

describe("the script policy's switch", () => {
  it("reports until it's told to block", () => {
    expect(cspHeader(false)).toBe("Content-Security-Policy-Report-Only");
    expect(cspHeader(true)).toBe("Content-Security-Policy");
  });
});
