import { describe, expect, it } from "vitest";
import { applicationPlatform, clickCounter, hostRoot, mayFillAt, onOneOf, openHosting, sameSite, siteOf } from "@/lib/site-trust";
import { senderAddress, senderDomain, senderProved, sharedMail } from "@/lib/mail-trust";
import { onApplicationSite } from "@/lib/engine-words";
import { pickLogin } from "@/lib/vault";
import { contactSenders } from "@/lib/inbox";
import { extractVerification, fromPortal } from "@/lib/verify-mail";

// whose site, and who really wrote: the two questions before anything of a student's leaves (audit, 23 dec 2026)
describe("whose site an address is on", () => {
  it("is the school's whole site, but one customer's corner of a shared service", () => {
    expect(siteOf("apply.ox.ac.uk")).toBe("ox.ac.uk");
    expect(siteOf("babsongrad.my.site.com")).toBe("babsongrad.my.site.com");
    expect(sameSite("babsongrad.my.site.com", "ttugradschool.my.site.com")).toBe(false);
    expect(sameSite("apply.x.edu", "login.x.edu")).toBe(true);
    expect(siteOf("app.school.herokuapp.com")).toBe("school.herokuapp.com");
    expect(hostRoot("babsongrad.my.site.com")).toBe("site.com"); // still what mail searches use
  });
  it("lets the agents fill in on the school's own site or a system only schools can use, and nowhere else", () => {
    const yale = ["https://apply.yale.edu/portal", "https://www.yale.edu"];
    expect(mayFillAt("https://gsas.yale.edu/waiver", yale)).toBe(true);
    expect(mayFillAt("https://gradcas2027.cas.myliaison.com/x", yale)).toBe(true);
    // what an address looks like proves nothing: these all carry an application system's usual words
    for (const u of ["https://yale-waiver.com/register/", "https://yale.edu.evil.com/apply/", "https://evil.com/account/login?r=yale.edu", "https://yaleapply.my.site.com/s/login", "https://docs.google.com/forms/d/1", "https://yale.zoom.us/webinar/register/1"]) expect(mayFillAt(u, yale), u).toBe(false);
    expect(mayFillAt("https://yale.edu", [])).toBe(false);
  });
  it("keeps a run on its own application too", () => {
    const portal = "https://apply.babson.edu/grad";
    expect(onApplicationSite("https://babsongrad.my.site.com/s/", portal, {})).toBe(true); // the school's own corner, by name
    expect(onApplicationSite("https://someoneelse.my.site.com/s/login", portal, {})).toBe(false);
    expect(onApplicationSite("https://evil.example.com/register/", portal, {})).toBe(false);
    expect(openHosting("x.my.site.com") && !applicationPlatform("x.my.site.com")).toBe(true);
    expect(onOneOf("javascript:alert(1)", [portal])).toBe(false);
  });
  it("knows a newsletter's click counter from a real page", () => {
    expect(clickCounter("https://mx.technolutions.net/ss/c/abc")).toBe(true);
    expect(clickCounter("https://click.email.yale.edu/?qs=1")).toBe(true);
    expect(clickCounter("https://apply.yale.edu/register/")).toBe(false);
  });
});

describe("who really sent an email", () => {
  const ok = "mx.google.com;\n dkim=pass header.i=@yale.edu header.s=s1 header.b=abc;\n spf=pass (google.com: domain of bounce@mail.yale.edu designates 1.2.3.4 as permitted sender) smtp.mailfrom=bounce@mail.yale.edu;\n dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=yale.edu";
  it("takes the address, never a name that looks like one", () => {
    expect(senderAddress('"admissions@yale.edu" <x@evil.com>')).toBe("x@evil.com");
    expect(senderDomain("Yale Admissions <grad.admissions@yale.edu>")).toBe("yale.edu");
    expect(senderAddress("not an address")).toBe("");
  });
  it("believes Gmail's own check, for that sender", () => {
    const from = "Yale <grad.admissions@yale.edu>";
    expect(senderProved(from, [ok])).toBe(true);
    expect(senderProved(from, ["mx.google.com; spf=pass smtp.mailfrom=bounce@mail.yale.edu; dmarc=none"])).toBe(true);
    expect(senderProved(from, [])).toBe(false);
    expect(senderProved(from, ["mx.google.com; dkim=pass header.i=@evil.com; spf=pass smtp.mailfrom=a@evil.com; dmarc=fail header.from=yale.edu"])).toBe(false);
    // a line the sender wrote themselves: under Gmail's own, or from another checker
    expect(senderProved(from, ["mx.google.com; dkim=fail header.i=@yale.edu; dmarc=fail header.from=yale.edu", ok])).toBe(false);
    expect(senderProved(from, [ok.replace("mx.google.com", "mx.evil.com")])).toBe(false);
    // the words inside Gmail's bracketed remarks aren't results
    expect(senderProved(from, ["mx.google.com; spf=fail (google.com: dmarc=pass header.from=yale.edu) smtp.mailfrom=a@evil.com"])).toBe(false);
  });
  it("treats someone on Gmail as one person, not as all of Gmail", () => {
    expect(sharedMail("gmail.com") && sharedMail("yahoo.co.uk") && sharedMail("outlook.com")).toBe(true);
    expect(sharedMail("yale.edu")).toBe(false);
    const c = contactSenders([
      { email: "Uncle.Sponsor@gmail.com", school_id: null },
      { email: "boss@zenithbank.com", school_id: null },
      { email: "aid@finaid.yale.edu", school_id: "s1" },
      { email: "prof@gmail.com", school_id: "s1" },
    ]);
    expect(c).toEqual({ domains: ["yale.edu"], people: ["uncle.sponsor@gmail.com", "boss@zenithbank.com", "prof@gmail.com"] });
  });
  it("only opens links on the application's own site", () => {
    const mail = { subject: "Verify your account", text: "https://other.my.site.com/verify?token=1", html: "" };
    expect(extractVerification(mail, "babsongrad.my.site.com").link).toBe(null);
    expect(extractVerification({ ...mail, text: "https://babsongrad.my.site.com/verify?token=1" }, "babsongrad.my.site.com").link).toContain("babsongrad");
    expect(fromPortal({ from: '"x@yale.edu" <a@evil.com>', text: "", html: "" }, "apply.yale.edu")).toBe(false);
  });
});

describe("where a saved password may go", () => {
  const row = (portal_host: string, application_id: string, created_at = "2026-12-01") => ({ portal_host, application_id, created_at });
  const rows = [row("apply.yale.edu", "yale"), row("babsongrad.my.site.com", "babson")];
  it("goes to the site it was made for", () => {
    expect(pickLogin(rows, "apply.yale.edu", "yale")?.application_id).toBe("yale");
    expect(pickLogin(rows, "login.yale.edu", "yale")?.application_id).toBe("yale");
  });
  it("never goes to another site, whatever application the page came from", () => {
    expect(pickLogin(rows, "yale-login.com", "yale")).toBe(null);
    expect(pickLogin(rows, "yale.edu.evil.com", "yale")).toBe(null);
    expect(pickLogin(rows, "otherschool.my.site.com", "babson")).toBe(null);
    expect(pickLogin(rows, "", "yale")).toBe(null);
  });
  it("follows an application whose form moved to another address", () => {
    expect(pickLogin([row("tefconnect.com", "tef")], "apply.tef.org", "tef", ["apply.tef.org"])?.application_id).toBe("tef");
    expect(pickLogin([row("tefconnect.com", "tef")], "evil.com", "tef", ["apply.tef.org"])).toBe(null);
  });
});
