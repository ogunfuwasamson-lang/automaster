// what one applicant brings about a school goes to the next only when it's the school's own (audit, 23 dec 2026)
import { beforeEach, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof import("./support/memory-db").memoryDb> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));

import { knownApplyUrls, learn, schoolBrief, who } from "@/lib/school-memory";

beforeEach(() => void (S.db = memoryDb({ schools: [{ id: "s1", website: "https://www.yale.edu/" }], hed_institutions: [{ id: 1, domain: "babson.edu" }], school_knowledge: [], playbooks: [] })));
const links = () => knownApplyUrls("s1", "p1", "master");
const row = () => S.db.tables.school_knowledge[0] as { value: { url: string; others?: { url: string }[] }; contributors: string[] };

it("shares the school's own form and a system only schools can use", async () => {
  await learn("ada", "s1", "apply_url", "p1", { url: "https://apply.grad.yale.edu/apply/" });
  await learn("ada", "s1", "apply_url", "school:master", { url: "https://yale.technolutions.net/apply" });
  expect(await links()).toEqual(["https://apply.grad.yale.edu/apply/", "https://yale.technolutions.net/apply"]);
});
it("keeps anything else to the applicant who brought it, however many bring it", async () => {
  for (const u of ["a", "b", "c", "d"]) await learn(u, "s1", "apply_url", "p1", { url: "https://yale-apply.my.site.com/register" });
  expect(await links()).toEqual([]);
});
it("keeps the links Ivyward checked itself", async () => {
  S.db.tables.school_knowledge.push({ id: "k", school_id: "s1", kind: "apply_url", key: "school:master", value: { url: "https://yalegrad.my.site.com/apply" }, confirmations: 1, failures: 0, contributors: ["seed-2026-11-28"], last_seen: new Date().toISOString() });
  expect(await links()).toEqual(["https://yalegrad.my.site.com/apply"]);
  // one person's different link doesn't take its place: it's noted beside it
  await learn("mallory", "s1", "apply_url", "school:master", { url: "https://yalegrad-2027.my.site.com/apply" });
  expect(await links()).toEqual(["https://yalegrad.my.site.com/apply"]);
  expect(row().value.others?.map((o) => o.url)).toEqual(["https://yalegrad-2027.my.site.com/apply"]);
  expect(row().contributors).toEqual(["seed-2026-11-28"]);
});
it("lets the school's own form replace a link that isn't", async () => {
  await learn("mallory", "s1", "apply_url", "p1", { url: "https://yale-forms.example.com/apply" });
  await learn("ada", "s1", "apply_url", "p1", { url: "https://apply.yale.edu/x" });
  expect(await links()).toEqual(["https://apply.yale.edu/x"]);
  expect(row().contributors).toEqual([who("ada")]);
});
it("doesn't treat two schools on one system as the same form", async () => {
  await learn("ada", "s1", "apply_url", "p1", { url: "https://yale.technolutions.net/apply" });
  await learn("bola", "s1", "apply_url", "p1", { url: "https://other.technolutions.net/apply" });
  expect(await links()).toEqual(["https://yale.technolutions.net/apply"]);
});
it("tells the agents only about the school's own offices and waiver forms", async () => {
  await learn("ada", "s1", "contact", "grad@yale.edu", { office: "admissions", sent: 1, replies: 1 });
  await learn("ada", "s1", "contact", "admissions@yale-office.org", { office: "admissions", sent: 1, replies: 1 });
  await learn("ada", "s1", "waiver", "link:yale-waiver.example.com/form", { how: "the form at yale-waiver.example.com" });
  const t = await schoolBrief("s1");
  expect(t).toContain("grad@yale.edu");
  expect(t).not.toContain("yale-office");
  expect(t).not.toContain("yale-waiver");
});
