// chrome photographs whatever tab is on screen: a picture taken after the applicant switched tabs must never be used
import { afterEach, describe, expect, it, vi } from "vitest";
import { chromePage } from "../extension/src/chrome-page";

function fakeChrome(onScreen: () => number) {
  const capture = vi.fn(async () => "data:image/jpeg;base64,AAAA");
  (globalThis as unknown as { chrome: unknown }).chrome = {
    tabs: {
      get: async (id: number) => ({ id, windowId: 1, active: true, url: "https://apply.school.edu/", status: "complete" }),
      update: async () => ({}),
      query: async () => [{ id: onScreen() }],
      captureVisibleTab: capture,
    },
    scripting: { executeScript: async () => [{ result: 1 }] },
  };
  return capture;
}
afterEach(() => {
  delete (globalThis as { chrome?: unknown }).chrome;
});

describe("the extension's screenshots", () => {
  it("takes none when another tab is on screen", async () => {
    const capture = fakeChrome(() => 99);
    await expect(chromePage(7).screenshot!()).rejects.toThrow(/another tab/);
    expect(capture).not.toHaveBeenCalled();
  });
  it("throws one away when they switched while it was taken", async () => {
    let n = 0;
    const capture = fakeChrome(() => (n++ === 0 ? 7 : 99));
    await expect(chromePage(7).screenshot!()).rejects.toThrow(/another tab/);
    expect(capture).toHaveBeenCalledTimes(1);
  });
});
