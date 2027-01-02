import { describe, expect, it } from "vitest";
import { askWords, countOf, greeting, known, lettersIn, refereeAsk, refereeLetter, refereeProblem, refereesNeeded, sameReferee } from "@/lib/referees";

// made-up people
describe("asking for a reference", () => {
  it("names as many people as is usual, until the school's own number is known", () => {
    expect([refereesNeeded("masters"), refereesNeeded("phd"), refereesNeeded("undergraduate"), refereesNeeded(null)]).toEqual([2, 2, 1, 2]);
    expect([refereesNeeded("masters", 3), refereesNeeded("masters", 0), refereesNeeded("phd", 9)]).toEqual([3, 0, 4]);
  });
  it("greets people the way a student would", () => {
    expect(greeting({ name: "Ada Bello", title: "Dr" })).toBe("Dear Dr Bello");
    expect(greeting({ name: "Prof. Ada Bello", title: "Head of Department" })).toBe("Dear Professor Bello");
    expect(greeting({ name: "Ada Bello", title: "Senior Lecturer" })).toBe("Dear Ada Bello");
    expect(greeting({ name: "Dr Bello", title: null })).toBe("Dear Dr Bello");
    expect(greeting({ name: " ", title: null })).toBe("Hello");
  });
  it("says how they know each other only when it reads as a sentence", () => {
    expect(known({ relationship: "Lecturer", organization: "Made-up University" })).toBe("You know my work, as my lecturer at Made-up University.");
    expect(known({ relationship: "He was my supervisor", organization: null })).toBe("You know my work, as my supervisor.");
    expect(known({ relationship: "HOD", organization: null })).toBe("You know my work, as my HOD.");
    expect(known({ relationship: "", organization: "Made-up University" })).toBe("You know my work from Made-up University.");
    expect(known({ relationship: "call 0800 111 222", organization: null })).toBeNull();
    expect(known({ relationship: null, organization: null })).toBeNull();
  });
  const bello = { name: "Ada Bello", title: "Dr", relationship: "Lecturer", organization: "Made-up University" };
  const msc = { programme: "MSc Finance", school: "Lakemoor", award: false, due: "2027-03-15" };
  it("writes a letter that's easy to say yes or no to", () => {
    const l = refereeLetter({ applicant: "Tobi Ade", referee: bello, apps: [msc] });
    expect(l.subject).toBe("Would you write me a reference for Lakemoor?");
    expect(l.body).toBe(`Dear Dr Bello,

I hope you're well. I'm applying for the MSc Finance at Lakemoor, and I'd be grateful if you would write me a reference. You know my work, as my lecturer at Made-up University.

The closing date is 15 March 2027. If you say yes, the school will write to you itself, usually with a link to its own form. I can send you my CV and the points I'd like them to hear about.

If you'd rather not, or there isn't enough time, please just tell me. I'll understand.

Thank you,
Tobi Ade`);
  });
  it("asks once for several schools, with each one's date", () => {
    const l = refereeLetter({ applicant: "Tobi Ade", referee: bello, apps: [msc, { programme: "MSc Economics", school: "Aldermere", award: false, due: null }, { ...msc, school: "Westbrook", due: "2027-04-01" }] });
    expect(l.subject).toBe("Would you write me references for three applications?");
    expect(l.body).toContain("I'm applying to three universities, and I'd be grateful if you would write me a reference for each.");
    expect(l.body).toContain("- MSc Finance at Lakemoor, closing 15 March 2027\n- MSc Economics at Aldermere\n- MSc Finance at Westbrook, closing 1 April 2027");
    expect(l.body).not.toContain("The closing date is");
  });
  it("is shorter to someone who has had an email already", () => {
    const l = refereeLetter({ applicant: "Tobi Ade", referee: bello, apps: [msc], wrote: true });
    expect(l.body).toContain("I wrote to you about a reference. I'm also applying for the MSc Finance at Lakemoor, and I'd be grateful if you would write for that one too.");
    expect(l.body).not.toContain("I hope you're well");
  });
  it("leaves out a date nobody knows, and names a scholarship as one", () => {
    const l = refereeLetter({ applicant: "Tobi Ade", referee: { name: "Ada Bello" }, apps: [{ programme: "Aldermere Scholarship", school: "Aldermere Foundation", award: true, due: null }] });
    expect(l.subject).toBe("Would you write me a reference for Aldermere Scholarship?");
    expect(l.body).not.toContain("closing date");
    expect(l.body).toContain("I'm applying for the Aldermere Scholarship from Aldermere Foundation, and");
    expect(l.body).toContain("the scholarship will write to you itself");
  });
});

describe("who's still to be named", () => {
  const who = { level: "masters" as const, have: 0 };
  it("goes by the school's own number, or what's usual until it's known", () => {
    expect(refereeAsk({ ...who, planned: null })).toEqual({ need: 2, more: 2, sure: false });
    expect(refereeAsk({ ...who, planned: 3, have: 1 })).toEqual({ need: 3, more: 2, sure: true });
    expect(refereeAsk({ ...who, planned: 0 })).toBeNull();
    expect(refereeAsk({ ...who, planned: null, have: 2 })).toBeNull();
    expect(refereeAsk({ ...who, planned: 2, asked: 2 })).toBeNull(); // already written to
    expect(refereeAsk({ ...who, planned: 2, letters: 2 })).toBeNull(); // the letters are here
  });
  it("reads the plan: none, a number, or nothing said", () => {
    expect(["2", "2-3", "two (2)", "0", "", null, "9"].map(countOf)).toEqual([2, 2, 2, 0, null, null, 5]);
    expect([{ references: 2 }, { references: 0 }, { references: 0, no_references: true }, { references: null }, null].map(lettersIn)).toEqual([2, null, 0, null, null]);
  });
  it("says it in a few words", () => {
    expect(askWords({ need: 2, more: 2, sure: true }, { school: "Lakemoor", level: "masters" })).toEqual({ title: "Who can write your references?", line: "Lakemoor asks for two. Pick people who know your work: a lecturer, a supervisor or a manager. Letters take weeks, so ask early." });
    expect(askWords({ need: 2, more: 1, sure: false }, { school: "Lakemoor", level: "masters" })).toMatchObject({ title: "Name one more person for your references", line: expect.stringContaining("Most master's programmes ask for two.") });
    expect(askWords({ need: 1, more: 1, sure: false }, { school: "Lakemoor", level: "undergraduate" })).toMatchObject({ title: "Who can write your reference?", line: expect.stringContaining("Most universities ask for one. Pick a teacher") });
  });
  it("says what's wrong with a name or an address", () => {
    expect(refereeProblem({ name: "Dr Ada Bello", email: "ada@example.edu" })).toBeNull();
    expect(refereeProblem({ name: "Dr Ada Bello", email: "" })).toContain("Add Dr Ada Bello's email");
    expect(refereeProblem({ name: "Dr Ada Bello", email: "ada@example" })).toContain("looks incomplete");
    expect(refereeProblem({ name: "0803 555", email: "ada@example.edu" })).toContain("their name");
    expect(refereeProblem({ name: "Tobi Ade", email: "Tobi@example.com" }, ["tobi@example.com"])).toContain("your own email");
  });
  it("knows somebody already on file", () => {
    const on = [{ name: "Dr. Ada Bello", email: null }, { name: "Femi Cole", email: "femi@example.com" }];
    expect(sameReferee({ name: "Ada Bello", email: "ada@example.edu" }, on)).toBe(on[0]);
    expect(sameReferee({ name: "F. Cole", email: "FEMI@example.com" }, on)).toBe(on[1]);
    expect(sameReferee({ name: "Femi Cole", email: "other@example.com" }, on)).toBeUndefined(); // two people can share a name
  });
});
