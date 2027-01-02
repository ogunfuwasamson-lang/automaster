import { describe, expect, it } from "vitest";
import { awardLine, bestEmail, bestText, bestWhatsApp, kept, pickAwards, pickProgrammes, programmeLine, type Best, type BestAward, type BestProgramme, whoAndWhere } from "@/lib/best-rules";
import { matchesNudge, rankNudges, TEMPLATES } from "@/lib/whatsapp-rules";
import { emailHtml } from "@/lib/email-layout";

const today = "2026-12-29";
const prog = (p: Partial<BestProgramme>): BestProgramme => ({ id: "a1", name: "MSc Public Health", school: "University of Leeds", country: "United Kingdom", deadline: "2027-01-15", band: null, funding: null, ...p });
const award = (a: Partial<BestAward>): BestAward => ({ id: "f1", name: "Stipendium Hungaricum 2027/2028", sponsor: "Government of Hungary", deadline: "2027-02-01", opens: null, full: true, amountUsd: null, covers: ["tuition", "stipend"], who: "For citizens of Ethiopia and some other countries.", score: 9, ...a });

describe("the two programmes", () => {
  it("takes the likeliest at two different schools, and never one about to close", () => {
    const rows = [
      prog({ id: "late", school: "Closing", deadline: "2026-12-31", band: "likely" }),
      prog({ id: "low", school: "Long way", band: "ambitious" }),
      prog({ id: "top", school: "Top", band: "likely" }),
      prog({ id: "top2", school: "top", name: "MSc Epidemiology", band: "likely" }),
      prog({ id: "second", school: "Second", band: "possible" }),
    ];
    expect(pickProgrammes(rows, today).map((r) => r.id)).toEqual(["top", "second"]);
  });
  it("keeps the library's own order when nothing can be judged, with a known date first", () => {
    const rows = [prog({ id: "x", school: "X", deadline: null }), prog({ id: "y", school: "Y" }), prog({ id: "z", school: "Z" })];
    expect(pickProgrammes(rows, today).map((r) => r.id)).toEqual(["y", "z"]);
  });
  it("puts one with time to apply before one that suits as well but closes within two weeks", () => {
    const rows = [prog({ id: "soon", school: "Soon", deadline: "2027-01-08", band: "possible" }), prog({ id: "b", school: "B", deadline: "2027-01-31", band: "possible" }), prog({ id: "c", school: "C", deadline: "2027-02-15", band: "possible" })];
    expect(pickProgrammes(rows, today).map((r) => r.id)).toEqual(["b", "c"]);
    // a likelier one still leads, and one that closes soon beats having nothing
    expect(pickProgrammes([...rows, prog({ id: "best", school: "Best", deadline: "2027-01-09", band: "likely" })], today).map((r) => r.id)).toEqual(["best", "b"]);
    expect(pickProgrammes(rows.slice(0, 1), today).map((r) => r.id)).toEqual(["soon"]);
  });
  it("knows one university by both of its names", () => {
    const rows = [prog({ id: "a", school: "TU Delft", band: "likely" }), prog({ id: "b", school: "Delft University of Technology", band: "likely" }), prog({ id: "c", school: "Lund University", band: "possible" })];
    expect(pickProgrammes(rows, today).map((r) => r.id)).toEqual(["a", "c"]);
  });
  it("puts one whose date the school confirms before one we only think closes then", () => {
    const rows = [prog({ id: "a", school: "A", band: "possible", deadline: "2027-02-01", sure: false }), prog({ id: "b", school: "B", band: "possible", deadline: "2027-02-01" }), prog({ id: "c", school: "C", band: "possible", deadline: "2027-02-01", form: true })];
    expect(pickProgrammes(rows, "2026-12-30").map((r) => r.id)).toEqual(["b", "a"]);
  });
  it("says to go by a date just read on the school's page when their own list still shows another", () => {
    const line = programmeLine(prog({ school: "York University", country: "Canada", deadline: "2027-03-24", sure: true, moved: true, funding: null }));
    expect(line).toBe("York University, Canada. That date is from the school's own page, so go by it even if your list still shows another.");
    expect(programmeLine(prog({ school: "York University", country: "Canada", deadline: "2027-03-24", sure: true, moved: false, funding: null }))).toBe("York University, Canada");
  });
  it("says when a date may not be theirs", () => {
    expect(programmeLine(prog({ school: "Friedrich Schiller University Jena", country: "Germany", deadline: "2027-08-31", sure: false, some: true, funding: "No tuition to pay, only a contribution each semester" }))).toBe(
      "Friedrich Schiller University Jena, Germany. No tuition to pay, only a contribution each semester. Other dates apply to some applicants, so check which one is yours first.",
    );
  });
  it("puts one with no tuition to pay ahead of one that suits as well", () => {
    const rows = [prog({ id: "fee", school: "A", band: "possible" }), prog({ id: "other", school: "B", band: "possible" }), prog({ id: "free", school: "University of Potsdam", band: "possible", free: true, funding: "No tuition to pay, only a contribution each semester" })];
    expect(pickProgrammes(rows, today).map((r) => r.id)).toEqual(["free", "fee"]);
  });
  it("offers a second one at the same school only when there's nothing else", () => {
    expect(pickProgrammes([prog({ id: "1" }), prog({ id: "2" })], today).map((r) => r.id)).toEqual(["1", "2"]);
  });
});

describe("the two scholarships", () => {
  it("puts one with a date to work to first, and never two from the same funder", () => {
    const rows = [
      award({ id: "nodate", sponsor: "Somebody", deadline: null, score: 9 }),
      award({ id: "hu" }),
      award({ id: "hu2", name: "Another from Hungary", score: 8.5 }),
      award({ id: "se", sponsor: "Swedish Institute", deadline: "2027-02-24", score: 8 }),
      award({ id: "gone", sponsor: "Late", deadline: "2027-01-02", score: 12 }),
    ];
    expect(pickAwards(rows, today).map((r) => r.id)).toEqual(["hu", "se"]);
  });
  it("gives one scholarship to compete for and one lower fee that comes with a place, never two such fees", () => {
    const vienna = award({ id: "vienna", sponsor: "University of Vienna", deadline: "2027-04-06", full: false, pays: "no tuition", score: 7.5 });
    const ghent = award({ id: "ghent", sponsor: "Ghent University", deadline: "2027-03-31", full: false, pays: "€1,229.70 a year instead of €12,557.70", score: 7.5 });
    const second = award({ id: "se", sponsor: "Swedish Institute", deadline: "2027-02-24", score: 8 });
    expect(pickAwards([vienna, second, ghent, award({ id: "hu", score: 9 })], today).map((r) => r.id)).toEqual(["hu", "ghent"]);
    // nothing to compete for: still never two of them
    expect(pickAwards([vienna, ghent], today).map((r) => r.id)).toEqual(["ghent"]);
    // it doesn't pay for living there, so it's never offered in a part of the world they didn't choose
    expect(pickAwards([award({ id: "hu" }), second, { ...ghent, outside: "Belgium" }], today).map((r) => r.id)).toEqual(["hu", "se"]);
  });
  it("leaves out one nobody can apply for today, because its site is offline", () => {
    const daad = award({ id: "daad", sponsor: "DAAD", deadline: "2027-02-01", score: 12, shut: true });
    expect(pickAwards([daad, award({ id: "hu" })], today).map((r) => r.id)).toEqual(["hu"]);
  });
  it("says each course has its own date when a lower fee has none", () => {
    const germany = award({ id: "de", name: "No tuition fees at Germany's public universities", sponsor: "Germany's public universities", deadline: null, full: false, automatic: true, pays: "only a contribution each semester, about €150 to €250", covers: ["tuition"], who: null });
    expect(awardLine(germany)).toBe("You'd pay only a contribution each semester, about €150 to €250. A place is all you need, but you'd still pay your own living costs. Each course closes on its own date.");
    const row = bestEmail({ first: null, programmes: [], awards: [germany], setup: false }, today, "https://tryivyward.com").blocks.find((b) => b.t === "rows");
    expect(row && "rows" in row ? row.rows[0].right : null).toBe("Dates vary");
  });
  it("ends with what has changed about applying", () => {
    expect(awardLine(award({ headsUp: "Its aid form is closed until about 15 January. Send the ISFAA form instead." }))).toMatch(/\. Its aid form is closed until about 15 January\. Send the ISFAA form instead\.$/);
  });
  it("says what's left to pay, and that living costs stay theirs", () => {
    const line = awardLine(award({ full: false, amountUsd: null, off: 100, automatic: true, pays: "no tuition", covers: ["tuition"], who: "For citizens of Ethiopia and some other countries." }));
    expect(line).toBe("You'd pay no tuition. For citizens of Ethiopia and some other countries. A place is all you need, but you'd still pay your own living costs.");
  });
  it("prefers one where they want to study, then a full one elsewhere with a date, then one whose date isn't out", () => {
    const here = award({ id: "here", sponsor: "York University", deadline: "2027-01-27", full: false, score: 4 });
    const there = award({ id: "there", sponsor: "Hungary", score: 8, outside: "Hungary" });
    const undated = award({ id: "undated", sponsor: "Somebody", deadline: null, score: 7 });
    expect(pickAwards([undated, there, here], today).map((r) => r.id)).toEqual(["here", "there"]);
    expect(pickAwards([undated, { ...there, deadline: null }, { ...undated, id: "anytime", sponsor: "Always", anytime: true }], today)[0].id).toBe("anytime");
  });
  it("puts one with time to apply before one that closes within two weeks, and still offers that one when there's nothing else", () => {
    const soon = award({ id: "soon", name: "Mastercard Foundation Scholars Program at Cambridge", sponsor: "Cambridge", deadline: "2027-01-06", score: 9 });
    const rows = [soon, award({ id: "hu", score: 8 }), award({ id: "se", sponsor: "Swedish Institute", deadline: "2027-02-24", score: 7 })];
    expect(pickAwards(rows, today).map((r) => r.id)).toEqual(["hu", "se"]);
    expect(pickAwards([soon], today).map((r) => r.id)).toEqual(["soon"]);
  });
  it("says what it pays and who it's for, from the record alone", () => {
    expect(awardLine(award({}))).toBe("Full funding: tuition and a living allowance. For citizens of Ethiopia and some other countries.");
    // a record lists what's covered by the alphabet: the tuition is still named first, and it's never the one left out
    expect(awardLine(award({ covers: ["housing", "insurance", "stipend", "travel", "tuition"], who: null }))).toBe("Full funding: tuition, a living allowance, travel and health insurance.");
    expect(awardLine(award({ full: false, amountUsd: 15875, covers: ["tuition"], who: null }))).toBe("Worth about $15,900.");
    expect(awardLine(award({ full: false, covers: [], who: "Open to international students." }))).toBe("Open to international students.");
    expect(awardLine(award({ full: false, covers: ["tuition"], off: 30, who: null }))).toBe("Takes up to 30% off tuition.");
  });
  it("works to the day the place itself has to be applied for, when an award wants that first", () => {
    const waiver = award({ id: "w", name: "Uppsala Global Scholarship", sponsor: "Uppsala University", covers: ["tuition"], full: false, amountUsd: null, off: 100, who: null, deadline: "2027-02-01", opens: "2027-01-16", place: "2027-01-15", score: 9 });
    expect(awardLine(waiver)).toBe("Can pay the whole tuition fee. Apply for the place itself by 15 January, then for the scholarship from 16 January to 1 February.");
    expect(awardLine({ ...waiver, opens: "2026-11-09" })).toBe("Can pay the whole tuition fee. Apply for the place itself by 15 January, then for the scholarship by 1 February.");
    expect(awardLine({ ...waiver, deadline: null, opens: null })).toBe("Can pay the whole tuition fee. Apply for the place itself by 15 January.");
    expect(awardLine({ ...waiver, covers: ["stipend", "tuition"], deadline: null, opens: null })).toBe("Can pay the whole tuition fee and a monthly allowance. Apply for the place itself by 15 January.");
    expect(awardLine({ ...waiver, amountUsd: 5400, deadline: null, opens: null })).toBe("Can pay the whole tuition fee. Apply for the place itself by 15 January.");
    // after that day (or too close to it) nobody new is sent there, though the scholarship itself is still open
    expect(pickAwards([waiver], "2026-12-29").map((a) => a.id)).toEqual(["w"]);
    expect(pickAwards([waiver], "2027-01-12")).toEqual([]);
    // only one university can be ranked first, so never two of these
    expect(pickAwards([waiver, { ...waiver, id: "w2", sponsor: "Lund University" }, award({ score: 5 })], "2026-12-29").map((a) => a.id)).toEqual(["w", "f1"]);
    const m = bestEmail({ first: "Ada", programmes: [], awards: [waiver], setup: false }, "2026-12-29", "https://x.test");
    expect(JSON.stringify(m.blocks)).toContain('"right":"Apply by 15 Jan"');
    expect(m.preheader).toContain("Your first date is 15 January");
    expect(JSON.stringify(m.blocks)).toContain("Uppsala Global Scholarship needs your application for the place itself by then. That's 17 days away.");
    const w = bestWhatsApp({ programmes: [], awards: [waiver], setup: false }, "2026-12-29");
    expect([w.awards, w.first]).toEqual(["Uppsala Global Scholarship (apply for the place by 15 January)", "15 January 2027"]);
    expect(w.next).toContain("which needs your application for the place by 15 January");
  });
  it("says what else it asks for, and when it isn't where they wanted to study", () => {
    const line = (a: Partial<BestAward>) => awardLine(award({ covers: [], who: null, ...a }));
    expect(line({ needs: "at least 3 years of work experience" })).toBe("Full funding. It asks for at least 3 years of work experience.");
    expect(line({ needs: "an age limit you'll need to check" })).toBe("Full funding. It has an age limit you'll need to check.");
    expect(line({ only: "programmes with a thesis", needs: "at least 3 years of work experience" })).toBe("Full funding. It's only for programmes with a thesis. It asks for at least 3 years of work experience.");
    expect(line({ nominated: true })).toBe("Full funding. Your own country has to nominate you too, and it can close earlier.");
    expect(line({ outside: "Hungary" })).toBe("Full funding. It's in Hungary, outside the places you chose, but it pays for everything.");
    expect(line({ automatic: true })).toBe("Full funding. It's decided from your application for a place, so there's no extra form.");
  });
});

const best: Best = {
  first: "Ada",
  programmes: [prog({}), prog({ id: "a2", name: "MSc Global Health", school: "Karolinska Institutet", country: "Sweden", deadline: null, funding: "Funding is possible here" })],
  awards: [award({}), award({ id: "f2", name: "SI Scholarships for Global Professionals", sponsor: "Swedish Institute", deadline: "2027-02-24", opens: "2027-02-08" })],
  setup: false,
};

describe("who gives it", () => {
  const said = (a: Partial<BestAward>) => whoAndWhere(award(a));
  it("names the university or government behind a scholarship, and the country, when its name doesn't", () => {
    expect(said({ name: "Axel Adler Scholarship", sponsor: "University of Gothenburg", where: "Sweden" })).toBe("University of Gothenburg, Sweden.");
    expect(said({ name: "Stipendium Hungaricum", sponsor: "Government of Hungary (Tempus Public Foundation), with the sending partner", where: "Hungary" })).toBe("Government of Hungary.");
    expect(said({ name: "International Cultural Service Program", sponsor: "University of Oregon", where: "the United States" })).toBe("University of Oregon, United States.");
    expect(said({ name: "Grants and scholarships for international students", sponsor: "St. Olaf College", where: "the United States" })).toBe("St. Olaf College, United States.");
    expect(said({ name: "Commonwealth Shared Scholarships", sponsor: "UK Foreign, Commonwealth and Development Office (FCDO) with the universities", where: "the United Kingdom" })).toBe("UK Foreign, Commonwealth and Development Office, United Kingdom.");
    expect(said({ name: "PhD positions in the Solar System School", sponsor: "Max Planck Institute for Solar System Research", where: "Germany" })).toBe("Max Planck Institute for Solar System Research, Germany.");
  });
  it("doesn't repeat what the name or the line already says", () => {
    expect(said({ name: "KAIST Scholarship for international undergraduates", sponsor: "KAIST", at: "KAIST", where: "South Korea" })).toBe("South Korea.");
    expect(said({ name: "Danish state scholarships at Aalborg University", sponsor: "Aalborg University", where: "Denmark" })).toBe("Denmark.");
    expect(said({ name: "Doctoral Programmes in Germany", sponsor: "DAAD (German Academic Exchange Service)", where: "Germany" })).toBe("DAAD.");
    expect(said({ name: "Stipendium Hungaricum", sponsor: null, where: "Hungary", outside: "Hungary" })).toBe("");
    expect(said({ name: "Türkiye Bursları (Türkiye Scholarships)", sponsor: "Government of Türkiye", where: "Türkiye" })).toBe("");
  });
});

describe("the university it's for, when somebody else pays", () => {
  const epsrc = { name: "Doctoral Landscape Award in Computer Science", sponsor: "Engineering and Physical Sciences Research Council", at: "University of Leeds", where: "the United Kingdom" };
  it("says both in the email, and the university on WhatsApp", () => {
    expect(whoAndWhere(award(epsrc))).toBe("Engineering and Physical Sciences Research Council, at the University of Leeds, United Kingdom.");
    expect(bestWhatsApp({ programmes: [], awards: [award(epsrc)], setup: false }, today).awards).toBe("Doctoral Landscape Award in Computer Science, the University of Leeds (closes 1 February)");
    expect(whoAndWhere(award({ ...epsrc, name: "Arts and Humanities Awards at Leeds" }))).toBe("Engineering and Physical Sciences Research Council, United Kingdom.");
    expect(whoAndWhere(award({ ...epsrc, sponsor: null }))).toBe("At the University of Leeds, United Kingdom.");
  });
});

describe("the message", () => {
  it("names all four with their dates, and says which closes first", () => {
    const m = bestEmail(best, today, "https://x.test");
    expect(m.subject).toBe("Ada, start with these two programmes and two scholarships");
    const text = bestText(best, today, "https://x.test", "https://x.test/stop");
    expect(text).toContain("- MSc Public Health (Closes 15 Jan)");
    expect(text).toContain("- MSc Global Health (Check the date)");
    expect(text).toContain("- SI Scholarships for Global Professionals (Opens 8 Feb)");
    expect(text).toContain("Closes 24 February.");
    expect(text).toContain("University of Leeds closes first, on 15 January. That's 17 days away.");
    expect(text).toContain("Log in and start: https://x.test/applications/a1");
    expect(text).toContain("Every school and funder makes its own decision");
    expect(text).toContain("Stop these emails: https://x.test/stop");
    expect(text).not.toMatch(/undefined|null|NaN/);
  });
  it("copes with one of each, or only scholarships", () => {
    const one = bestEmail({ ...best, first: null, programmes: best.programmes.slice(0, 1), awards: best.awards.slice(0, 1) }, today, "https://x.test");
    expect(one.subject).toBe("Start with this programme and this scholarship");
    expect(bestEmail({ ...best, programmes: best.programmes.slice(0, 1) }, today, "https://x.test").subject).toBe("Ada, start with this programme and these two scholarships");
    const only = bestEmail({ ...best, programmes: [] }, today, "https://x.test");
    expect(only.subject).toBe("Ada, start with these two scholarships");
    expect(JSON.stringify(only.blocks)).toContain("/shortlist?view=scholarships");
    expect(JSON.stringify(only.blocks)).not.toContain("Which subject");
  });
  it("asks for their subject when that's why there's no programme", () => {
    const text = bestText({ ...best, programmes: [], subject: true }, today, "https://x.test", "https://x.test/stop");
    expect(text).toContain("Which subject do you want to study?");
    expect(text).toContain("Add your subject: https://x.test/profile?tab=overview&fill=1#missing");
  });
  it("asks for the two missing answers when there's nothing to match on", () => {
    const m = bestEmail({ first: null, programmes: [], awards: [award({})], setup: true }, today, "https://x.test");
    expect(m.subject).toBe("Two answers and you'll see your matches");
    expect(JSON.stringify(m.blocks)).toContain("https://x.test/onboarding");
    expect(emailHtml({ headline: m.headline, blocks: m.blocks })).toContain("Stipendium Hungaricum");
  });
});

describe("on WhatsApp", () => {
  const all = new Set<string>(Object.values(TEMPLATES));
  it("says the same four things, on one line each", () => {
    const n = matchesNudge({ campaign: "c", ...best }, "Ada", today, all)!;
    expect(n.template).toBe(TEMPLATES.matches);
    expect(n.path).toBe("shortlist");
    expect(n.params[1]).toBe("MSc Public Health at University of Leeds and MSc Global Health at Karolinska Institutet");
    expect(n.params[2]).toContain("Stipendium Hungaricum 2027/2028, Government of Hungary (closes 1 February)");
    expect(n.params[3]).toBe("15 January 2027");
    expect(n.params.join("")).not.toMatch(/\n|\t| {4}/);
  });
  it("never states a date as the school's when it isn't", () => {
    const now = "2026-12-30";
    const guess: Best = { first: "Ada", setup: false, programmes: [prog({ name: "MSc Computing", school: "University of Ottawa", country: "Canada", deadline: "2027-02-01", sure: false, funding: null })], awards: [] };
    const m = bestEmail(guess, now, "https://x.test");
    const text = JSON.stringify(m);
    expect(text).toContain("Likely 1 Feb");
    expect(text).toContain("We couldn't confirm that date on the school's own page, so check it first.");
    expect(text).toContain("University of Ottawa may close first, on 1 February");
    expect(m.preheader).toContain("may close on 1 February");
    expect(text).not.toMatch(/ closes (first|on)/);
    const w = bestWhatsApp(JSON.parse(JSON.stringify(kept(guess))) as Best, now);
    expect(w.first).toBe("1 February 2027 (check it with the school)");
    expect(w.next).toContain("which may close on 1 February");
  });
  it("tells a scholarship's date from the course's own", () => {
    const now = "2026-12-30";
    const form: Best = { first: null, setup: false, programmes: [prog({ name: "Undergraduate admission", school: "Toronto Metropolitan University", country: "Canada", deadline: "2027-02-16", form: true, funding: null })], awards: [] };
    const text = JSON.stringify(bestEmail(form, now, "https://x.test"));
    expect(text).toContain("Funding 16 Feb");
    expect(text).toContain("That date is for its scholarships. The course itself can close on another day, so check both.");
    expect(text).toContain("Toronto Metropolitan University's scholarship round closes first, on 16 February");
  });
  it("says the same from what's kept of the email as from the picks themselves", () => {
    const paid = { ...best, awards: [award({ name: "Doctoral Landscape Award", sponsor: "Engineering and Physical Sciences Research Council", at: "University of Leeds", place: "2027-01-20" }), ...best.awards.slice(1)] };
    const later = JSON.parse(JSON.stringify(kept(paid))) as Best;
    expect(bestWhatsApp(later, today)).toEqual(bestWhatsApp(paid, today));
    expect(bestWhatsApp(later, today).awards).toContain("Doctoral Landscape Award, the University of Leeds (apply for the place by 20 January)");
  });
  it("uses the weekly update until Meta approves the new message", () => {
    const n = matchesNudge({ campaign: "c", ...best }, "Ada", today, new Set([TEMPLATES.weekly]))!;
    expect(n.template).toBe(TEMPLATES.weekly);
    expect(n.params[1]).toContain("your best matches are MSc Public Health");
    expect(n.params[2]).toBe("log in at tryivyward.com today and start with University of Leeds, which closes on 15 January");
    expect(matchesNudge({ campaign: "c", ...best }, "Ada", today, new Set())).toBeNull();
  });
  it("asks someone who hasn't finished setting up to answer in the chat", () => {
    const n = matchesNudge({ campaign: "c", programmes: [], awards: best.awards, setup: true }, "", today, all)!;
    expect(n.template).toBe(TEMPLATES.weekly);
    expect(n.params[0]).toBe("there");
    expect(n.params[2]).toContain("answer two quick questions");
  });
  it("comes after a deadline in the next three days and before everything else", () => {
    const apps = [{ id: "d", school: "Leeds", status: "preparing", deadline: "2026-12-31" }] as unknown as Parameters<typeof rankNudges>[0]["apps"];
    const ranked = rankNudges({ apps, appDoc: null } as unknown as Parameters<typeof rankNudges>[0], null, "Ada", today, all, {}, { credits: true, best: { campaign: "c", ...best } });
    expect(ranked.map((n) => n.key.split(":")[0])).toEqual(["deadline", "matches", "credits"]);
  });
});
