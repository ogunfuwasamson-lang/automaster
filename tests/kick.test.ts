import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const noteFailure = vi.fn();
vi.mock("@/lib/gmail", () => ({ appUrl: () => "https://tryivyward.com" }));
vi.mock("@/lib/caught", () => ({ caught: (name: string, fallback: unknown) => async (e: unknown) => (noteFailure(name, e), fallback) }));
const { kick, kickTarget } = await import("@/lib/kick");
const FORMS = "https://ivywardforms-abc.agent37.app";

describe("where background work runs", () => {
  const called: string[] = [];
  let answer: (url: string) => Promise<Response>;
  beforeEach(() => {
    called.length = 0;
    noteFailure.mockReset();
    answer = async () => new Response("{}");
    vi.stubGlobal("fetch", (url: string) => (called.push(url), answer(url)));
    vi.stubEnv("RUNNER_URL", FORMS);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it("sends only form filling to the second machine, and only when there is one", () => {
    expect(kickTarget("/api/runner/work", "https://a.b", FORMS)).toBe(`${FORMS}/api/runner/work`);
    expect(kickTarget("/api/worker/drain", "https://a.b", FORMS)).toBe("https://a.b/api/worker/drain");
    expect(kickTarget("/api/runner/work", "https://a.b", "")).toBe("https://a.b/api/runner/work");
    // the worker's secret goes with it: only a plain https address will do
    expect(kickTarget("/api/runner/work", "https://a.b", "http://x.y")).toBe("https://a.b/api/runner/work");
    expect(kickTarget("/api/runner/work", "https://a.b", "https://x.y/path")).toBe("https://a.b/api/runner/work");
  });
  it("lets it work when it takes longer than the call waits", async () => {
    answer = async () => Promise.reject(Object.assign(new Error("timed out"), { name: "TimeoutError" }));
    await kick("/api/runner/work");
    expect(called).toEqual([`${FORMS}/api/runner/work`]);
    expect(noteFailure).not.toHaveBeenCalled();
  });
  it("does the work here when the second machine is down, and counts it", async () => {
    answer = async (url) => (url.startsWith(FORMS) ? new Response("", { status: 502 }) : new Response("{}"));
    await kick("/api/runner/work");
    expect(called).toEqual([`${FORMS}/api/runner/work`, "https://tryivyward.com/api/runner/work"]);
    expect(noteFailure).toHaveBeenCalledTimes(1);
  });
});
