import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { SITE, pictureOf } from "@/lib/site";

// google kept finding dead picture links, and a translated or funding page shared on whatsapp showed no picture
// (28 dec 2026)
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

describe("the picture a page is shared with", () => {
  it("is the page's own where its folder draws one, the site's everywhere else", () => {
    expect(pictureOf("/guides/study-in-france")).toBe(`${SITE.url}/guides/study-in-france/opengraph-image`);
    expect(pictureOf("/schools/canada/ontario/halden")).toBe(`${SITE.url}/schools/canada/ontario/halden/opengraph-image`);
    for (const p of ["/es/becas/mext", "/fr/etudier-a-l-etranger/senegal", "/funding/some-award-5f946a", "/countries/canada", "/pt/guias/x"]) expect(pictureOf(p), p).toBe(`${SITE.url}/opengraph-image`);
  });
  it("own pictures are really drawn", () => {
    for (const d of ["guides/[slug]", "scholarships/[slug]", "scholarships/deadlines", "study-abroad/[country]", "universities/[slug]", "schools/[country]/[region]/[slug]"]) expect(existsSync(`src/app/${d}/opengraph-image.tsx`), d).toBe(true);
  });
  it("a page that sets its own openGraph names a picture, or has one beside it", () => {
    const missing = [...walk("src/app"), ...walk("src/components")].filter((f) => f.endsWith(".tsx")).flatMap((f) => {
      const lines = readFileSync(f, "utf8").split("\n");
      return lines.flatMap((l, i) => (/openGraph: \{/.test(l) && !/images:/.test(lines.slice(i, i + 3).join(" ")) && !existsSync(join(dirname(f), "opengraph-image.tsx")) ? [`${f}:${i + 1}`] : []));
    });
    expect(missing).toEqual([]);
  });
});
