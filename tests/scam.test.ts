import { describe, it, expect } from "vitest";
import { realReasons, scamSignals } from "@/lib/scam";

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

describe("the reasons it gives", () => {
  const text = "Your visa is ready. To release it, pay a $180 release fee by bank transfer within 24 hours. Don\u2019t reply to this email.";
  const why = (words: string, title = "Schools don't ask for this") => ({ words, title, body: "Because." });
  it("only points at words that are in the message", () => {
    expect(realReasons(text, [why("$180 release fee"), why("a gift card"), why("within 24 hours.")]).map((r) => r.words)).toEqual(["$180 release fee", "within 24 hours"]);
    // the quote marks and apostrophes a model puts in don't matter
    expect(realReasons(text, [why('"Don\'t reply to this email."')]).map((r) => r.words)).toEqual(["Don't reply to this email"]);
  });
  it("says each thing once, and four at most", () => {
    expect(realReasons(text, [why("$180 release fee"), why("pay a $180 release fee"), why("bank transfer")]).map((r) => r.words)).toEqual(["$180 release fee", "bank transfer"]);
    const many = ["Your visa", "is ready", "To release it", "bank transfer", "within 24 hours"].map((w) => why(w));
    expect(realReasons(text, many)).toHaveLength(4);
  });
  it("needs a title, and trims the full stops the app adds itself", () => {
    expect(realReasons(text, [why("bank transfer", " ")])).toEqual([]);
    expect(realReasons(text, [{ words: "bank transfer", title: "It can't be undone.", body: "Real fees go through the school's own site." }])).toEqual([{ words: "bank transfer", title: "It can't be undone", body: "Real fees go through the school's own site" }]);
  });
});
