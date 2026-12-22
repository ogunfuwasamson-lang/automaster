import { describe, expect, it, vi } from "vitest";

const lookup = vi.fn();
vi.mock("node:dns/promises", () => ({ lookup: (...a: unknown[]) => lookup(...a), default: { lookup: (...a: unknown[]) => lookup(...a) } }));
vi.mock("server-only", () => ({}));

const err = (code: string) => Object.assign(new Error(code), { code });

describe("a school link whose site doesn't exist", () => {
  it("is refused, however much its name looks like an application system (imperial, 6 dec 2026)", async () => {
    lookup.mockRejectedValue(err("ENOTFOUND"));
    const { checkPortal } = await import("@/lib/apply-crawl");
    expect(await checkPortal("https://imperialuk.elluciancrmrecruit.com/Apply/Account/Login")).toMatchObject({ ok: false, verdict: "missing" });
  });
  it("isn't called made up when only the lookup failed, and that isn't remembered", async () => {
    lookup.mockReset();
    lookup.mockRejectedValueOnce(err("EAI_AGAIN"));
    const { isPublicUrl, noSuchHost } = await import("@/lib/net-guard");
    expect(await isPublicUrl("https://apply.busy.edu/")).toBe(false);
    lookup.mockResolvedValue([{ address: "93.184.216.34" }]);
    expect(await isPublicUrl("https://apply.busy.edu/")).toBe(true);
    expect(await noSuchHost("https://apply.busy.edu/")).toBe(false);
  });
});
