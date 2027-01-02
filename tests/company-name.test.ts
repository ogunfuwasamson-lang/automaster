import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// the App Store and Google Play check that the website belongs to the company that publishes the apps, by its registered
// name: a trade name on the site isn't enough
describe("the company behind Ivyward", () => {
  for (const file of ["src/components/landing/site-chrome.tsx", "src/app/terms/page.tsx", "src/app/privacy/page.tsx"])
    it(`is named in full in ${file}`, () => expect(readFileSync(file, "utf8")).toContain("Flolyt Technology Limited"));
});
