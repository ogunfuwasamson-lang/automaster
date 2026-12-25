import { describe, expect, it } from "vitest";
import { shortName, shortNames } from "@/lib/school-name";

// what a phone's headings call a school. the full name is still what letters and forms use
const SAID: [string, string][] = [
  // the way people say them
  ["Massachusetts Institute of Technology", "MIT"], ["The London School of Economics and Political Science", "LSE"], ["London School of Economics and Political Science (LSE)", "LSE"], ["New York University", "NYU"],
  ["Hong Kong University of Science and Technology", "HKUST"], ["Ecole Polytechnique Federale de Lausanne", "EPFL"], ["The Pennsylvania State University", "Penn State"], ["Washington University in St. Louis", "WashU"],
  ["Rheinland-Pfälzische Technische Universität Kaiserslautern-Landau", "RPTU"], ["Ludwig-Maximilians-Universität München", "LMU Munich"], ["King’s College London", "King's"], ["Texas A&M University", "Texas A&M"],
  // a system's campuses are told apart
  ["University of California, Davis", "UC Davis"], ["University of California-San Diego", "UC San Diego"], ["University of California, Los Angeles", "UCLA"], ["University of California, Davis, School of Law", "UC Davis"],
  ["University of North Carolina at Chapel Hill", "UNC Chapel Hill"], ["The University of Texas at Austin", "UT Austin"], ["University of Texas Rio Grande Valley", "UT Rio Grande Valley"], ["University of Massachusetts Amherst", "UMass Amherst"],
  ["University of Massachusetts, Lowell", "UMass Lowell"], ["California State University, Long Beach", "Cal State Long Beach"], ["Indian Institute of Technology Bombay", "IIT Bombay"], ["Technische Universität Dresden", "TU Dresden"],
  ["University of Maryland, Baltimore County", "UMBC"], ["University of Maryland, College Park", "Maryland"],
  // a place, or a name
  ["University of Toronto", "U of T"], ["The University of Manchester", "Manchester"], ["University of Wisconsin-Madison", "Wisconsin-Madison"], ["University of Nebraska at Omaha", "Nebraska Omaha"], ["University of Oxford, Saïd Business School", "Oxford"],
  ["Université de Montréal", "Montréal"], ["Université Paris-Saclay", "Paris-Saclay"], ["Universität zu Köln", "Köln"], ["Università degli Studi di Milano", "Milano"], ["Universiteit Leiden", "Leiden"], ["University of the West Indies", "West Indies"],
  ["Kingsbridge University", "Kingsbridge"], ["Kingsbridge University, School of Business", "Kingsbridge"], ["The Ohio State University", "Ohio State"], ["Dartmouth College", "Dartmouth"], ["Karolinska Institute", "Karolinska"],
  // names that say nothing once they're cut keep their words
  ["American University", "American University"], ["The Open University", "The Open University"], ["University of Technology and Applied Sciences", "University of Technology and Applied Sciences"], ["University of the Arts Bremen", "University of the Arts Bremen"],
  ["Universidad Politécnica de Madrid", "Universidad Politécnica de Madrid"], ["National Taiwan University", "National Taiwan University"], ["Boston College", "Boston College"], ["Technical University of Applied Sciences Regensburg", "Technical University of Applied Sciences Regensburg"],
  ["Harbin Institute of Technology", "Harbin Institute of Technology"], ["University", "University"], ["", ""],
];

describe("what a school is called on a phone", () => {
  it.each(SAID)("%s", (name, short) => expect(shortName(name)).toBe(short));

  it("never calls two of someone's schools the same", () => {
    const names = ["University of York", "York University", "University of Kingsbridge", "Kingsbridge College", "University of Rivenhall, Online", "University of Rivenhall, Overseas", "University of California, Davis", "University of California, Irvine"];
    const said = shortNames([...names, "University of York"]);
    expect(new Set(said.values()).size).toBe(names.length);
    expect(said.get("University of York")).toBe("York");
    expect(said.get("Kingsbridge College")).toBe("Kingsbridge College");
    expect(said.get("University of Rivenhall, Online")).toBe("University of Rivenhall, Online");
  });

  it("is never longer than the name itself", () => { for (const [name] of SAID) expect(shortName(name).length).toBeLessThanOrEqual(name.length); });
});
