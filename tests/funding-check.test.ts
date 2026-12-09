import { describe, it, expect } from "vitest";
import { needsExpert, nextCheckAt, nextDeadline, pageText, quoteOnPage, readable, robotsAllows, statusFor, textHash, verifiedChanges } from "@/lib/funding-check";

const page = pageText(`<html><head><style>.x{}</style><script>var a=1</script></head><body>
  <h1>Example Excellence Scholarship</h1><p>Award: &euro;1,200 per month&nbsp;for up to 24 months.</p>
  <p>Application deadline: 15 March 2027</p></body></html>`);

describe("funding recheck", () => {
  it("reads a page's words without its code", () => {
    expect(page).toContain("Example Excellence Scholarship");
    expect(page).not.toContain("var a");
    // the same words hash the same however the markup changes; different words don't
    expect(textHash(pageText("<p>Award: 1,200</p>"))).toBe(textHash(pageText("<div>Award:   1,200</div>")));
    expect(textHash(pageText("<p>Award: 1,200</p>"))).not.toBe(textHash(pageText("<p>Award: 1,500</p>")));
  });

  it("reads data services and the data pages hand their scripts", () => {
    const api = JSON.stringify({ title: "Bourse X", montant: "<div>1 200 &euro; par mois</div>", nested: [{ dates: "Deadline: 1 March 2027" }] });
    expect(quoteOnPage("1 200 € par mois", readable(api, "application/json"))).toBe(true);
    expect(quoteOnPage("Deadline: 1 March 2027", readable(api))).toBe(true);
    const inertia = `<div id="app" data-page="${JSON.stringify({ props: { scholarship: { name: "Vice-Chancellor's Award", eligibility: "Open to students from Kenya" } } }).replace(/"/g, "&quot;")}"></div>`;
    expect(quoteOnPage("Open to students from Kenya", readable(inertia, "text/html"))).toBe(true);
  });

  it("finds a quote whatever its spacing and punctuation, never other words", () => {
    expect(quoteOnPage("Application deadline:  15 March 2027", page)).toBe(true);
    expect(quoteOnPage("application deadline 15 march 2027", page)).toBe(true);
    expect(quoteOnPage("Application deadline: 15 April 2027", page)).toBe(false);
    expect(quoteOnPage("", page)).toBe(false);
  });

  it("obeys robots.txt, wildcards included", () => {
    const robots = "User-agent: *\nDisallow: /*?\nAllow: /scholarships/\n\nUser-agent: badbot\nDisallow: /";
    expect(robotsAllows(robots, "https://x.org/scholarships/a", "ivyward-funding-check")).toBe(true);
    expect(robotsAllows(robots, "https://x.org/search?q=a", "ivyward-funding-check")).toBe(false);
    expect(robotsAllows(robots, "https://x.org/scholarships/a", "badbot/1.0")).toBe(false);
    expect(robotsAllows("", "https://x.org/a", "any")).toBe(true);
  });

  it("looks again a quarter on, or the day after a sooner deadline", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    expect(nextCheckAt(null, now).slice(0, 10)).toBe("2027-03-04");
    expect(nextCheckAt("2027-01-10", now).slice(0, 10)).toBe("2027-01-11");
    expect(nextCheckAt("2026-11-01", now).slice(0, 10)).toBe("2027-03-04");
  });

  it("works out status from the dates", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    expect(statusFor({ deadline: "2027-01-10" }, now)).toBe("open");
    expect(statusFor({ deadline: "2026-11-30" }, now)).toBe("closed");
    expect(statusFor({ deadline: null }, now)).toBe("unknown");
    expect(statusFor({ rolling: true }, now)).toBe("rolling");
    expect(statusFor({ opens_on: "2027-02-01", deadline: "2027-04-01" }, now)).toBe("upcoming");
    expect(statusFor({ status: "discontinued", deadline: "2027-04-01" }, now)).toBe("discontinued");
  });

  it("keeps only the changes the page itself states", () => {
    const old = { amount_min: 1000, amount_max: 1000, currency: "EUR", deadline: "2026-03-15" };
    const changes = verifiedChanges(
      old,
      { still_offered: true, amount_min: 1200, amount_max: 1200, currency: "EUR", deadline: "2027-03-15", evidence: { amount_min: "€1,200 per month", amount_max: "€1,200 per month", deadline: "Application deadline: 15 March 2027" } },
      page,
    );
    expect(changes).toEqual({ amount_min: 1200, amount_max: 1200, deadline: "2027-03-15" });
    const invented = verifiedChanges(old, { still_offered: false, amount_min: 5000, amount_max: 5000, currency: "USD", deadline: "2027-05-01", evidence: { amount_min: "$5,000", deadline: "1 May 2027", still_offered: "no longer offered" } }, page);
    expect(invented).toEqual({});
  });

  it("sends only big awards' key changes, or an ending, to the expert", () => {
    expect(needsExpert({ amount_usd: 30_000 }, { deadline: "2027-03-15" })).toBe(true);
    expect(needsExpert({ amount_usd: 2_000 }, { deadline: "2027-03-15" })).toBe(false);
    expect(needsExpert({ amount_usd: 2_000, full_funding: true }, { amount_max: 900 })).toBe(true);
    expect(needsExpert({ amount_usd: 100 }, { still_offered: false })).toBe(true);
    expect(needsExpert({ amount_usd: 50_000 }, {})).toBe(false);
  });
});

describe("a second application window", () => {
  it("moves the deadline on to the next listed date, and closes when none is left", () => {
    const windows = [{ date: "2027-02-26", label: "Window 1" }, { date: "2027-05-21", label: "Window 2" }];
    expect(nextDeadline(windows, "2027-02-27")).toBe("2027-05-21");
    expect(nextDeadline(windows, "2027-02-26")).toBe("2027-02-26");
    expect(nextDeadline(windows, "2027-05-22")).toBeNull();
    expect(nextDeadline([], "2027-01-01")).toBeNull();
    expect(nextDeadline(null, "2027-01-01")).toBeNull();
  });
});
