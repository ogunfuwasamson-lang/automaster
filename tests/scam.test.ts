import { describe, it, expect } from "vitest";
import { scamSignals } from "@/lib/scam";

describe("scam shield", () => {
  it("flags the scholarship fee scam", () => {
    const r = scamSignals({
      from: "Admissions Office <harvard.scholarship.board@gmail.com>",
      subject: "Congratulations: full scholarship",
      text: "Congratulations, you have been selected for a full scholarship. To release your award, pay the processing fee of $250 via Western Union within 48 hours.",
    });
    expect(r.level).toBe("high");
    expect(r.signals).toEqual(expect.arrayContaining(["asks you to pay a fee to receive a scholarship, an admission or a visa", "wants payment by money transfer, gift cards or crypto", "is sent from a personal email address, not a school's or a government's"]));
  });

  it("flags the overseas landlord", () => {
    const r = scamSignals({ text: "I am currently abroad on a mission so I can't show you the flat, but send the first month rent and deposit before viewing and I will post the keys." });
    expect(r.level).not.toBe("low");
    expect(r.signals[0]).toMatch(/deposit before you've seen the place/);
  });

  it("leaves a real offer email alone", () => {
    const r = scamSignals({
      from: "Graduate Admissions <gradadmissions@utoronto.ca>",
      subject: "Your offer of admission",
      text: "We are pleased to offer you admission to the MSc in Data Science. Please accept your offer in the applicant portal by April 15. A tuition deposit of CAD 1,000 is payable through the student account.",
    });
    expect(r.level).toBe("low");
  });

  it("is wary of a guaranteed visa", () => {
    expect(scamSignals({ text: "Visa guaranteed! Our agent at the embassy will process it, pay the fee to him directly." }).level).toBe("high");
  });
});
