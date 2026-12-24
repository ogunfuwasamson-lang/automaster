// the choice on a school's list that is the applicant's answer, and above all the ones that only look like it
import { describe, expect, it } from "vitest";
import { countryAbroad, countryCode, countryOf, languageOf } from "@/lib/country-codes";
import { clashes, namesFor, nearest, sameOption, shownAs } from "@/lib/same-answer";

const all = (rows: [string, string[], string | null][], pick: (v: string, o: string[]) => string | null = sameOption) => {
  const wrong = rows.map(([v, o, want]) => ({ v, got: pick(v, o), want })).filter((x) => x.got !== x.want);
  expect(wrong).toEqual([]);
};

describe("a choice that only looks like the answer is never taken", () => {
  it("countries", () =>
    all([
      ["Nigeria", ["Nepal", "Netherlands", "New Zealand", "Nicaragua", "Niger"], null],
      ["Niger", ["Nepal", "Netherlands", "Nigeria", "Norway"], null],
      ["Nigeria", ["Nigerien", "Ghanaian", "Norwegian"], null],
      ["Oman", ["Poland", "Romania", "Rwanda"], null],
      ["Mali", ["Kenya", "Malawi", "Somalia"], null],
      ["Dominican Republic", ["Denmark", "Djibouti", "Dominica"], null],
      ["Dominica", ["Denmark", "Dominican Republic"], null],
      ["Guinea", ["Ghana", "Guinea-Bissau", "Equatorial Guinea", "Papua New Guinea"], null],
      ["Guinea-Bissau", ["Ghana", "Guinea"], null],
      ["Sudan", ["South Sudan", "Spain"], null],
      ["Samoa", ["American Samoa", "Spain"], null],
      ["Congo", ["Congo, Democratic Republic of the", "Chad"], null],
      ["Democratic Republic of the Congo", ["Congo", "Chad"], null],
      ["Ireland", ["Iceland", "Northern Ireland"], null],
      ["India", ["British Indian Ocean Territory", "Iran"], null],
      ["South Korea", ["Kenya", "Korea, Democratic People's Republic of"], null],
      ["United States", ["United Kingdom", "United States Minor Outlying Islands"], null],
      ["United States", ["Inside the European Union", "Outside the United States"], null],
      ["Netherlands", ["Nepal", "Netherlands Antilles"], null],
      ["United Kingdom", ["England", "Scotland", "Wales", "Northern Ireland"], null],
      ["United Kingdom", ["United Kingdom - England", "United Kingdom - Scotland", "Uruguay"], null],
      ["Jersey", ["New Jersey", "New York"], null],
    ]));
  it("universities", () =>
    all([
      ["University of Lagos", ["Lagos State University", "Obafemi Awolowo University", "Other"], null],
      ["Lagos State University", ["University of Lagos", "Lagos State University of Education", "Lagos State University of Science and Technology"], null],
      ["University of Nigeria", ["American University of Nigeria", "National Open University of Nigeria"], null],
      ["University of Benin", ["Benin State University", "University of Ibadan"], null],
      ["Federal University of Technology, Minna", ["Federal University of Technology, Akure", "Federal University of Technology, Owerri"], null],
      ["University of Lagos", ["University of Lagos, Akoka", "University of Lagos, Idi-Araba"], null],
      ["University of Ghana", ["University of Ghana College of Health Sciences", "University of Cape Coast"], null],
      ["University College London", ["University of London", "Imperial College London", "King's College London"], null],
    ]));
  it("everything else", () =>
    all([
      ["Male", ["Female", "Prefer not to say"], null],
      ["Man", ["Woman", "Other"], null],
      ["Father", ["Step-father", "Father-in-law", "Mother"], null],
      ["No", ["Yes", "No preference"], null],
      ["No", ["Yes", "Not sure"], null],
      ["Yes", ["Yes/No", "N/A"], null],
      ["Applicable", ["Not applicable", "Exempt"], null],
      ["College", ["Some college", "High school"], null],
      ["MSc", ["MBA", "PhD"], null],
      ["Virginia", ["Vermont", "West Virginia"], null],
      ["Second Class", ["First Class", "Second Class Upper", "Second Class Lower"], null],
      ["Year 1", ["Year 10", "Year 11"], null],
      ["Fall 2027", ["Fall 2028", "Spring 2027"], null],
      ["Postgraduate", ["Undergraduate", "Foundation"], null],
      ["Atlantis", ["Nigeria", "Ghana"], null],
      ["Lagos", ["Lagos, Nigeria", "Lagos, Portugal"], null],
      ["Master of Science in Computer Science and Engineering", ["Master of Science in Computer Science and Engineering Management", "Other"], null],
      ["Master of Science in Computer Science and Engineering Management", ["Master of Science in Computer Science and Engineering", "Other"], null],
      ["Master of Science in Computer Science", ["Master of Science in Computer Sec", "Master of Science in Computer Sys"], null],
    ]));
});

describe("the answer in the school's own words", () => {
  it("countries", () =>
    all([
      ["Nigeria", ["Niger", "Nigeria (NG)", "Norway"], "Nigeria (NG)"],
      ["Nigeria", ["NE - Niger", "NG - Nigeria"], "NG - Nigeria"],
      ["Nigeria", ["Nigerien", "Nigerian", "Norwegian"], "Nigerian"],
      ["Nigerian", ["Niger", "Nigeria"], "Nigeria"],
      ["Nigeria", ["NIGER", "NIGERIA"], "NIGERIA"],
      ["Nigeria", ["Niger, Republic of", "Nigeria, Federal Republic of"], "Nigeria, Federal Republic of"],
      ["Ivory Coast", ["Costa Rica", "Côte d'Ivoire", "Croatia"], "Côte d'Ivoire"],
      ["Cote d'Ivoire", ["Iraq", "Ivory Coast"], "Ivory Coast"],
      ["South Korea", ["Korea, Democratic People's Republic of", "Korea, Republic of"], "Korea, Republic of"],
      ["Democratic Republic of the Congo", ["Congo (Brazzaville)", "Congo (Kinshasa)"], "Congo (Kinshasa)"],
      ["Tanzania", ["Taiwan", "Tanzania, United Republic of"], "Tanzania, United Republic of"],
      ["Turkey", ["Tunisia", "Türkiye"], "Türkiye"],
      ["United States", ["United Kingdom", "United States of America"], "United States of America"],
      ["United Kingdom", ["United Arab Emirates", "UK"], "UK"],
      ["England", ["France", "United Kingdom"], "United Kingdom"],
      ["England", ["United Kingdom - England", "United Kingdom - Wales"], "United Kingdom - England"],
      ["Gambia", ["Gabon", "The Gambia"], "The Gambia"],
      ["Eswatini", ["Sweden", "Swaziland"], "Swaziland"],
      ["Hong Kong", ["Honduras", "China (Hong Kong)"], "China (Hong Kong)"],
    ]));
  it("countries on a form in another language", () =>
    all([
      ["Kenya", ["Katar", "Kenia", "Kirgisistan"], "Kenia"],
      ["Nigeria", ["Niger", "Nigéria", "Norvège"], "Nigéria"],
      ["Niger", ["Nigéria", "Norvège", "Ouganda"], null],
      ["South Africa", ["Afghanistan", "Afrique du Sud", "Albanie"], "Afrique du Sud"],
      ["Ivory Coast", ["Ecuador", "Elfenbeinküste", "Estland"], "Elfenbeinküste"],
      ["Egypt", ["Afghanistan", "Ägypten", "Albanien"], "Ägypten"],
      ["Nigeria", ["Нигер", "Нигерия", "Норвегия"], "Нигерия"],
    ]));
  it("universities", () =>
    all([
      ["University of Lagos", ["Lagos State University", "University of Lagos, Akoka"], "University of Lagos, Akoka"],
      ["University of Lagos", ["University of Lagos (UNILAG)", "University of Ibadan"], "University of Lagos (UNILAG)"],
      ["University of Lagos", ["UNILAG - University of Lagos", "LASU - Lagos State University"], "UNILAG - University of Lagos"],
      ["University of Lagos, Akoka", ["University of Lagos", "University of Ibadan"], "University of Lagos"],
      ["University of Lagos", ["The University of Lagos Nigeria", "University of Ibadan Nigeria"], "The University of Lagos Nigeria"],
      ["The University of Manchester", ["Manchester Metropolitan University", "University of Manchester"], "University of Manchester"],
    ]));
  it("degrees, terms, months, yes and no", () =>
    all([
      ["Bachelor's degree", ["High school", "Bachelor", "Master"], "Bachelor"],
      ["Bachelor", ["High school", "Bachelors degree", "Masters degree"], "Bachelors degree"],
      ["Master's degree", ["Bachelors", "Masters"], "Masters"],
      ["MSc", ["Bachelor's degree", "Master's degree"], "Master's degree"],
      ["Bachelor's degree", ["B - Bachelor's degree or equivalent", "M - Master's degree or equivalent"], "B - Bachelor's degree or equivalent"],
      ["Second Class Upper", ["Second Class (Lower Division)", "Second Class (Upper Division)"], "Second Class (Upper Division)"],
      ["Fall 2027", ["Fall / Automne 2027", "Winter / Hiver 2028"], "Fall / Automne 2027"],
      ["September 2027", ["Fall 2027", "Spring 2028"], "Fall 2027"],
      ["Fall", ["Spring 2027", "Fall 2027"], "Fall 2027"],
      ["Full-time", ["Full time study", "Part time study"], "Full time study"],
      ["Yes", ["Yes, I do", "No"], "Yes, I do"],
      ["No", ["Yes - I am", "No - I am not"], "No - I am not"],
      ["Yes", ["Oui / Yes", "Non / No"], "Oui / Yes"],
      ["Yes", ["Ja", "Nein"], "Ja"],
      ["March", ["Jan", "Feb", "Mar", "Apr"], "Mar"],
      ["May", ["04", "05", "06"], "05"],
      ["05", ["January", "February", "March", "April", "May", "June"], "May"],
      ["Male", ["Male (M)", "Female (F)"], "Male (M)"],
      ["Male", ["Féminin / Female", "Masculin / Male"], "Masculin / Male"],
      ["Single", ["Married", "Single (never married)"], "Single (never married)"],
      ["Married", ["S", "M", "D", "W"], "M"],
      ["Lagos", ["Lagos State", "Kano State"], "Lagos State"],
      ["English", ["English Language", "French"], "English Language"],
      ["French", ["Deutsch", "Englisch", "Französisch"], "Französisch"],
      ["+234", ["United Kingdom (+44)", "Nigeria (+234)", "Niger (+227)"], "Nigeria (+234)"],
      ["Civil Engineering", ["Engineering, Civil", "Engineering, Mechanical"], "Engineering, Civil"],
      ["Prefer not to say", ["Male", "Female", "I prefer not to say"], "I prefer not to say"],
      ["Master of Science in Computer Engineering", ["Master of Science in Computer Engin", "Master of Science in Computer Scien"], "Master of Science in Computer Engin"],
    ]));
});

it("a list that hasn't all been seen only gives the answer itself", () => {
  const sure = (v: string, o: string[]) => sameOption(v, o, 3);
  all(
    [
      ["Lagos", ["Lagos State", "Lagos, Portugal"], null],
      ["Computer Science", ["Computer Science and Engineering"], null],
      ["Computer Science", ["Computer Sciences"], "Computer Sciences"],
      ["Nigeria", ["Nicaragua", "Niger"], null],
      ["Nigeria", ["Niger", "Nigeria (NG)"], "Nigeria (NG)"],
      ["Economics", ["Economics and Finance"], null],
    ],
    sure,
  );
  // once it has: the answer with a note beside it, and still not one that's only the nearest
  expect(sameOption("Computer Science", ["Computer Science (MSc)", "Computer Science and Business (MSc)"])).toBe("Computer Science (MSc)");
  expect(sameOption("Economics", ["Economics and Finance", "History"])).toBe(null);
});

it("knows a country by any of its names, and its codes", () => {
  expect(["Nigeria (+234)", "566 Nigeria", "Federal Republic of Nigeria", "NGA Nigeria", "nigerian"].map((t) => countryOf(t)?.iso)).toEqual(["NG", "NG", "NG", "NG", "NG"]);
  expect(["Virgin Islands", "Congolese", "Nigeria / Niger", "Other than Nigeria", "Lagos", "Select a country", ""].map((t) => countryOf(t))).toEqual([null, null, null, null, null, null, null]);
  expect([countryCode("Ivory Coast", 3), countryCode("Papua New Guinea", 3), countryCode("Germany", 2), countryCode("Lagos", 3)]).toEqual(["CIV", "PNG", "DE", null]);
  expect([countryAbroad("Vereinigtes Königreich"), countryAbroad("Kongo, Demokratische Republik"), countryAbroad("尼日利亚"), countryAbroad("Bitte wählen")]).toEqual(["GB", "CD", "NG", null]);
  expect([languageOf("Yoruba"), languageOf("Englisch"), languageOf("anglais"), languageOf("Physics")]).toEqual(["yo", "en", "en", null]);
  expect(namesFor("United Kingdom").slice(0, 2)).toEqual(["UK", "Great Britain"]);
});

it("a look-alike picked by the AI is turned down, and a fair answer isn't", () => {
  const no: [string, string][] = [["Nigeria", "Niger"], ["Nigeria", "Ghana"], ["University of Lagos", "Lagos State University"], ["University of Nigeria", "American University of Nigeria"], ["Ireland", "Northern Ireland"]];
  const yes: [string, string][] = [["Nigeria", "Nigeria (NG)"], ["Nigeria", "Africa"], ["Nigeria", "Other"], ["University of Lagos", "University"], ["University of Lagos", "Foreign university"], ["University of Lagos", "UNILAG - University of Lagos"], ["Bachelor's degree", "University degree"], ["English", "United Kingdom"]];
  expect(no.filter(([v, o]) => !clashes(v, o))).toEqual([]);
  expect(yes.filter(([v, o]) => clashes(v, o))).toEqual([]);
});

it("reads what a control shows, whole words only", () => {
  const is: [string, string][] = [["Nigeria", "Nigeria (NG)"], ["NG", "Nigeria"], ["Nigeria ✕", "Nigeria"], ["University of Lag…", "University of Lagos"]];
  const not: [string, string][] = [["Niger", "Nigeria"], ["NE", "Nigeria"], ["Select", "Nigeria"], ["", "Nigeria"]];
  expect(is.filter(([s, t]) => !shownAs(s, t))).toEqual([]);
  expect(not.filter(([s, t]) => shownAs(s, t))).toEqual([]);
});

it("shows the nearest of a long list, with Other, in the list's own order", () => {
  const list = [...Array.from({ length: 900 }, (_, i) => `College number ${i}`), "Lagos State University", "Other institution", ...Array.from({ length: 900 }, (_, i) => `School of trade ${i}`), "University of Lagos"];
  const some = nearest(["Nigeria", "University of Lagos"], list, 40);
  expect(some).toHaveLength(40);
  expect(some).toEqual(expect.arrayContaining(["Lagos State University", "Other institution", "University of Lagos"]));
  expect(some).toEqual([...some].sort((a, b) => list.indexOf(a) - list.indexOf(b)));
  expect(nearest(["United Kingdom"], [...Array.from({ length: 99 }, (_, i) => `Land ${i}`), "Great Britain"], 3)).toContain("Great Britain");
});
