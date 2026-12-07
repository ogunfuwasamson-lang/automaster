import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { groupPassFailures, passName } from "@/lib/pass-failures";

// review R6: the worker's scheduled passes no longer swallow their failures
const rpc = vi.fn();
const alert = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ admin: () => ({ rpc }) }));
vi.mock("@/lib/alerts", () => ({ alert: (...a: unknown[]) => alert(...a) }));
const { caught, errorText } = await import("@/lib/caught");

describe("a scheduled pass that fails", () => {
  beforeEach(() => {
    rpc.mockReset();
    alert.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  it("gets its fallback, is counted by name, and the first of the day is emailed", async () => {
    rpc.mockResolvedValueOnce({ data: 1, error: null });
    await expect(Promise.reject(new Error("send failed for ada@example.com")).catch(caught("digests", 0))).resolves.toBe(0);
    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe("note_task_failure");
    expect(args.p_task).toBe("digests");
    expect(args.p_message).not.toContain("ada@example.com");
    expect(alert).toHaveBeenCalledTimes(1);
    rpc.mockResolvedValueOnce({ data: 2, error: null });
    await Promise.reject(new Error("again")).catch(caught("digests", 0));
    expect(alert).toHaveBeenCalledTimes(1);
  });
  it("never throws, even when counting fails", async () => {
    rpc.mockRejectedValueOnce(new Error("database down"));
    await expect(Promise.reject("x").catch(caught("inbox", null))).resolves.toBeNull();
    rpc.mockResolvedValueOnce({ data: null, error: { message: "missing table" } });
    await expect(Promise.reject("x").catch(caught("inbox", 7))).resolves.toBe(7);
    expect(alert).not.toHaveBeenCalled();
  });
  it("reads the text of anything thrown", () => {
    expect(errorText(new Error("plain"))).toBe("plain");
    expect(errorText(new TypeError("bad"))).toBe("TypeError: bad");
    expect(errorText({ message: "relation missing", code: "42P01" })).toBe("relation missing");
    expect(errorText("text")).toBe("text");
    expect(errorText({ a: 1 })).toBe('{"a":1}');
  });
});

describe("failed passes on Agents and system", () => {
  it("adds up each pass's hours, newest first, with the latest error", () => {
    const g = groupPassFailures([
      { task: "digests", hour: "2026-12-07T08:00:00Z", count: 3, last_message: "older", last_at: "2026-12-07T08:40:00Z" },
      { task: "inbox", hour: "2026-12-07T09:00:00Z", count: 1, last_message: "x", last_at: "2026-12-07T09:01:00Z" },
      { task: "digests", hour: "2026-12-07T10:00:00Z", count: 2, last_message: "newer", last_at: "2026-12-07T10:05:00Z" },
    ]);
    expect(g.map((p) => [p.task, p.n, p.message])).toEqual([
      ["digests", 5, "newer"],
      ["inbox", 1, "x"],
    ]);
  });
  it("has a readable name for every pass the worker counts", () => {
    const files = ["src/app/api/worker/route.ts", "src/app/api/worker/drain/route.ts", "src/lib/digest.ts", "src/lib/weekly.ts"];
    const names = new Set(files.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/(?:caught|noteFailure)\("([A-Za-z]+)"/g)].map((m) => m[1])));
    expect(names.size).toBeGreaterThan(20);
    for (const n of names) expect(passName(n), n).not.toBe(n);
  });
});
