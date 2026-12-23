// the "do you need a visa?" answer on a school's form (audit, 23 dec 2026: a UK citizen applying to the US got "No")
import { expect, it } from "vitest";
import { countryIso, needsVisa, sameCountry } from "@/lib/visa-need";

const visa = (citizenship: string, country: string, o: { otherCitizenship?: string; residence?: string } = {}) => needsVisa({ citizenship, ...o }, country);

it("tells apart countries that start with the same letters", () => {
  expect(visa("United Kingdom", "United States")).toBe("Yes");
  expect(visa("Australia", "Austria")).toBe("Yes");
  expect(visa("Niger", "Nigeria")).toBe(null); // neighbours in ECOWAS: theirs to answer
  expect(visa("South Africa", "South Korea")).toBe("Yes");
  expect(sameCountry("United Arab Emirates", "UK")).toBe(false);
});
it("answers for most applicants, however the country is written", () => {
  for (const [c, s] of [["Nigeria", "US"], ["Nigerian", "UK"], ["Ghana", "Canada"], ["Burkinabé", "France"], ["Egyptian", "Türkiye"], ["Jordanian", "Korea"], ["Ethiopia", "Hong Kong SAR"], ["India", "UAE"]] as const) expect([c, s, visa(c, s)]).toEqual([c, s, "Yes"]);
  expect(visa("British", "UK")).toBe("No");
  expect(visa("American", "USA")).toBe("No");
});
it("knows who moves freely", () => {
  expect(visa("Germany", "Netherlands")).toBe("No");
  expect(visa("Swiss", "Austria")).toBe("No");
  expect(visa("Irish", "United Kingdom")).toBe("No");
  expect(visa("United Kingdom", "Ireland")).toBe("No");
  expect(visa("United Kingdom", "France")).toBe("Yes");
  expect(visa("France", "United Kingdom")).toBe("Yes");
  expect(visa("Nigeria", "Germany", { otherCitizenship: "Italian" })).toBe("No");
});
it("leaves it to the applicant when it isn't certain", () => {
  expect(visa("Canada", "United States")).toBe(null);
  expect(visa("Bachelor Of Business", "United Kingdom")).toBe(null);
  expect(visa("", "United Kingdom")).toBe(null);
  expect(visa("Nigeria", "Belgium, Austria, Germany, Denmark (multi-country consortium)")).toBe(null);
  expect(visa("Nigeria", "United Kingdom", { residence: "United Kingdom" })).toBe(null);
  expect(visa("Nigeria", "United Kingdom", { otherCitizenship: "something" })).toBe(null);
});
it("knows every country a school on the list is in, and no made-up ones", () => {
  for (const c of "Argentina|Austria|Brazil|Burkina Faso|Chile|China|Colombia|Czech Republic|Denmark|Finland|Hong Kong|Hungary|Iran|Israel|Italy|Japan|Kenya|Korea|Latvia|Lebanon|Malaysia|Mexico|Morocco|Norway|Portugal|Qatar|Saudi Arabia|Singapore|South Korea|Spain|Sweden|Switzerland|Taiwan|Thailand|Turkey|Türkiye|UAE|UK|US|USA|The Gambia|Cote d'Ivoire|Côte d’Ivoire".split("|")) expect([c, countryIso(c)]).toEqual([c, expect.stringMatching(/^[A-Z]{2}$/)]);
  expect(countryIso("UK")).toBe("GB");
  expect(countryIso("Europe")).toBe(null);
  expect(countryIso("Nin")).toBe(null);
});
