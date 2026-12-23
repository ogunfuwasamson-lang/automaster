import { describe, expect, it } from "vitest";
import { askedFor } from "@/lib/app/explore";
import { namesFor } from "@/lib/programme-name";

// a programme someone found themselves, typed or shared from Safari (lib/app/explore addProgramme)
describe("a programme they add", () => {
  it("reads a page's address out of what Safari shares", () => {
    const a = askedFor("MSc Fintech | Bellmont University https://www.bellmont.example/msc-fintech.");
    expect(a).toMatchObject({ url: "https://www.bellmont.example/msc-fintech" });
    // a link alone never names a programme: only the page can
    expect(namesFor({ school: "", program: "unknown" }, a!)).toBeNull();
    expect(namesFor({ school: "Bellmont University", program: "MSc Fintech" }, a!)).toEqual({ school: "Bellmont University", program: "MSc Fintech" });
  });

  it("tells a school from its programme, either way round", () => {
    expect(askedFor("MSc Fintech at Bellmont University")).toMatchObject({ school: "Bellmont University", program: "MSc Fintech", url: "" });
    expect(askedFor("Bellmont University, MSc Fintech")).toMatchObject({ school: "Bellmont University", program: "MSc Fintech" });
    // "in" belongs to a degree's name, or to a city's: it never splits them
    expect(askedFor("MSc in Fintech at Bellmont University")).toMatchObject({ school: "Bellmont University", program: "MSc in Fintech" });
    expect(askedFor("University of Bellmont in Oslo")).toMatchObject({ school: "University of Bellmont in Oslo" });
    const only = askedFor("Bellmont")!;
    expect(only.school).toBe("Bellmont");
    expect(namesFor({ school: "Bellmont University", program: "" }, only)).toBeNull(); // no programme invented
  });

  it("only takes public pages", () => {
    for (const bad of ["http://localhost/x", "http://127.0.0.1/x", "https://10.0.0.8/x", "https://me:pw@bellmont.example/x", "https://bellmont.example:8443/x", "http://intranet.local/x", "http://[::1]/", "??", "a"]) expect(askedFor(bad), bad).toBeNull();
  });
});
