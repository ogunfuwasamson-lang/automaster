import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { copyPath, planCopies } from "@/lib/file-copy-plan";

const U = "11111111-2222-4333-8444-555555555555";
const name = (i: number) => `${U}/doc-${i}/cv.pdf`;
let rows: { storage_path: string; mime_type: string }[] = [];
const saved = vi.fn();
vi.mock("@/lib/gmail", () => ({ appUrl: () => "https://tryivyward.com" }));
const q = { select: () => q, not: () => q, order: () => q, range: async (a: number) => ({ data: a ? [] : rows, error: null }), upsert: async (r: { value: string }) => void saved(JSON.parse(r.value)) };
vi.mock("@/lib/supabase/admin", () => ({ admin: () => ({ from: () => q, storage: { from: () => ({ download: async (p: string) => (p.includes("lost") ? { data: null, error: { message: "Object not found" } } : { data: new Blob([p]), error: null }) }) } }) }));
const { sweepFileCopies } = await import("@/lib/file-copies");

describe("what a sweep sends and drops", () => {
  it("sends what has no copy and drops the copy of a deleted file", () => {
    expect(planCopies([name(1), name(2)], [name(2), name(3)])).toEqual({ send: [name(1)], drop: [name(3)], held: 0 });
  });
  it("drops nothing when many files vanish at once: that's what the copies are for", () => {
    const copies = Array.from({ length: 1134 }, (_, i) => name(i));
    expect(planCopies([], copies)).toEqual({ send: [], drop: [], held: 1134 });
    expect(planCopies(copies.slice(40), copies).drop).toHaveLength(40);
    expect(planCopies(copies.slice(80), copies)).toMatchObject({ drop: [], held: 80 });
  });
  it("writes a file's name safely into the address", () => {
    expect(copyPath(`${U}/d/Résumé #1 (final).pdf`)).toBe(`/_copies/${U}/d/R%C3%A9sum%C3%A9%20%231%20(final).pdf`);
  });
});

describe("a sweep", () => {
  let kept: string[];
  const sent: { url: string; method: string; headers: Record<string, string> }[] = [];
  const on = { "x-ivw-copies": "1" };
  beforeEach(() => {
    kept = [];
    sent.length = 0;
    saved.mockReset();
    vi.stubEnv("FRONT_PROXY_SECRET", "s");
    vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
      sent.push({ url, method: init.method ?? "GET", headers: init.headers as Record<string, string> });
      if (init.method === "PUT") return Response.json({ stored: true }, { status: 201, headers: on });
      if (init.method === "DELETE") return Response.json({ dropped: JSON.parse(String(init.body)).keys.length }, { headers: on });
      return Response.json({ files: kept.map((key) => ({ key })), cursor: null }, { headers: on });
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it("copies what's missing, drops what was deleted, and writes down the result", async () => {
    rows = [1, 2, 3].map((i) => ({ storage_path: name(i), mime_type: "application/pdf" }));
    kept = [name(3), name(9)];
    expect(await sweepFileCopies()).toMatchObject({ files: 3, copied: 2, dropped: 1, left: 0, failed: 0 });
    const puts = sent.filter((s) => s.method === "PUT");
    expect(puts).toHaveLength(2);
    expect(puts[0].headers["x-sha256"]).toMatch(/^[0-9a-f]{64}$/);
    expect(saved).toHaveBeenCalledTimes(1);
  });
  it("tells the operator what failed without naming anyone's file", async () => {
    rows = [{ storage_path: `${U}/lost/Ada Obi passport.pdf`, mime_type: "application/pdf" }, { storage_path: name(1), mime_type: "application/pdf" }];
    const e = await sweepFileCopies().catch((x: Error) => x.message);
    expect(e).toBe("1 of 2 files weren't copied; the last said: Object not found");
    expect(saved.mock.calls[0][0]).toMatchObject({ copied: 1, failed: 1 });
  });
  it("fails loudly when the worker isn't in front of the site", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 404 }));
    await expect(sweepFileCopies()).rejects.toThrow("didn't answer for file copies");
  });
  it("does nothing on a copy of the app with no worker in front", async () => {
    vi.stubEnv("FRONT_PROXY_SECRET", "");
    expect(await sweepFileCopies()).toBeNull();
    expect(sent).toEqual([]);
  });
});
