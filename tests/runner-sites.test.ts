import { describe, expect, it } from "vitest";
import { onApplicationSite } from "@/lib/cloud-engine";

// review A1 and A2: which sites a run may fill forms on, and what counts as the same site
describe("runner: this application's sites", () => {
  const ox = "https://apply.ox.ac.uk/apply/start";
  it("counts the portal's whole site, not every .ac.uk address", () => {
    expect(onApplicationSite("https://www.ox.ac.uk/admissions/graduate", ox, {})).toBe(true);
    expect(onApplicationSite("https://www.cam.ac.uk/apply", ox, {})).toBe(false);
    expect(onApplicationSite("https://apply.monash.edu/form", "https://www.monash.edu/study", {})).toBe(true);
    expect(onApplicationSite("https://www.unimelb.edu.au/form", "https://www.monash.edu/study", {})).toBe(false);
  });
  it("counts known application platforms and sign-in providers", () => {
    expect(onApplicationSite("https://gradcas.liaisoncas.com/applicant-ux/#/login", ox, {})).toBe(true);
    expect(onApplicationSite("https://www.applyweb.com/public/inquiry", ox, {})).toBe(true);
    expect(onApplicationSite("https://login.microsoftonline.com/common/oauth2", ox, {})).toBe(true);
  });
  it("counts the portal the finder checked", () => {
    expect(onApplicationSite("https://admissions.example.edu/form", ox, { portal: { ok: true, url: "https://admissions.example.edu/apply" } })).toBe(true);
    expect(onApplicationSite("https://admissions.example.edu/form", ox, { portal: { ok: false, url: "https://admissions.example.edu/apply" } })).toBe(false);
  });
  it("doesn't count anywhere else", () => {
    expect(onApplicationSite("https://forms.example.com/collect", ox, {})).toBe(false);
  });
  it("has nothing to say about pages without a web address", () => {
    expect(onApplicationSite("about:blank", ox, {})).toBe(true);
    expect(onApplicationSite("not a url", ox, {})).toBe(true);
  });
});

// review A3: a Submit pressed on an earlier run, with no confirmation since, is held for the applicant once
describe("runner: Submit pressed on an earlier run", async () => {
  const { EARLIER_SUBMIT, pressedBefore } = await import("@/lib/cloud-engine");
  it("holds an application before pressing Submit again", () => {
    expect(pressedBefore({ submitEarlier: true })).toEqual([EARLIER_SUBMIT]);
    expect(pressedBefore({ submitEarlier: false })).toEqual([]);
    expect(pressedBefore({})).toEqual([]);
  });
  it("doesn't hold a follow-up job (a webinar form, a waiver request)", () => {
    expect(pressedBefore({ submitEarlier: true }, "register for the webinar")).toEqual([]);
  });
});
