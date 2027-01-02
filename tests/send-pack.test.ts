// an application the applicant sends themselves: every answer in the order forms ask for it, from the same sheet the agents
// fill forms from, and the files that go with it. the applicant here is made up
import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryDb } from "./support/memory-db";

const S = vi.hoisted(() => ({ db: null as unknown as Record<string, unknown>, me: "ada" as string | null, sheets: {} as Record<string, unknown> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => S.db }));
vi.mock("@/lib/supabase/server", () => ({ requireUser: async () => (S.me ? { user: { id: S.me } } : null) }));
vi.mock("@/lib/runner", () => ({ loadSheet: async (uid: string, id: string) => S.sheets[`${uid}:${id}`] ?? null }));

import { NextRequest } from "next/server";
import { GET } from "@/app/api/applications/[id]/files/route";
import { buildSheet } from "@/lib/fillsheet";
import { loadProfile } from "@/lib/profile";
import { missingPapers, packOf, saidDate, sizeOf } from "@/lib/send-pack";
import { attachment } from "@/lib/sheet-file";

const essay = { artifact_id: "e1", title: "Statement of purpose", prompt: "Why hydrology?", kind: "statement_of_purpose", text: "The river reached our street in 2021." };
const sheet = (details: Record<string, string> = {}) =>
  buildSheet({
    applicationId: "a1", school: "Harbourview University", program: "MSc Hydrology", degree: "MSc", portalUrl: "https://apply.harbourview.example", attested: true, accountEmail: "ada@example.com", schoolCountry: "Canada",
    profile: loadProfile({
      identity: { full_name: "Ada Chiamaka Okafor", citizenship: "Nigeria", country_of_residence: "Nigeria", city: "Lagos" },
      goals: { study_level: "masters", target_term: "fall-2027" },
      education: [{ institution: "Eastgate University", degree: "BSc", field: "Geology", country: "Nigeria", start: "2012-09", end: "2016-06", grade: "Second Class Upper" }],
      work: [{ company: "Water Board", role: "Field officer", location: "Lagos", start: "2017-02", end: null, highlights: ["Mapped the drains of one ward"] }],
      stories: [{ title: "The night of the flood", summary: "We moved the pumps.", metrics: [] }],
      tests: [{ name: "IELTS", status: "taken", score: "7.5", date: "2026-08-14" }],
    }),
    details: { legal_first_name: "Ada", legal_middle_name: "Chiamaka", legal_last_name: "Okafor", date_of_birth: "1994-03-14", phone: "+234 803 555 0100", address_line1: "1 Marina", city: "Lagos", country: "Nigeria", ...details } as never,
    recommenders: [{ name: "Dr Funmi Bello", email: "funmi@eastgate.example", title: "Senior lecturer", organization: "Eastgate University", relationship: "former_boss", phone: null }] as never,
    essays: [essay],
    documents: [{ id: "d1", kind: "cv", filename: "Ada CV.docx" }],
  });

const rows = (id: string, s = sheet()) => Object.fromEntries((packOf(s).find((p) => p.id === id)?.cards ?? []).flatMap((c) => c.rows.map((r) => [r.label, r.value])));

describe("what's ready to copy", () => {
  it("comes in the order forms ask for it, and only what there is", () => {
    expect(packOf(sheet()).map((p) => p.id)).toEqual(["programme", "you", "address", "studies", "tests", "work", "people"]);
    expect(packOf(sheet({ first_language: "Igbo" })).at(-1)!.id).toBe("more");
    for (const p of packOf(sheet())) for (const c of p.cards) for (const r of c.rows) expect(r.value.trim(), r.key).not.toBe("");
  });
  it("has one answer for each box, written the way a person writes it", () => {
    expect(rows("you")).toMatchObject({ "First name": "Ada", "Middle name": "Chiamaka", "Last name": "Okafor", "Date of birth": "14 March 1994", Phone: "+234 803 555 0100", "Phone, without the country code": "8035550100", "Do you need a student visa?": "Yes" });
    expect(rows("studies")).toEqual({ "School or university": "Eastgate University", Degree: "BSc", Subject: "Geology", Country: "Nigeria", Started: "September 2012", Finished: "June 2016", Result: "Second Class Upper" });
    expect(rows("work")).toMatchObject({ Employer: "Water Board", Started: "February 2017", Finished: "Still there", "What you did": "Mapped the drains of one ward" });
    expect(rows("people")).toMatchObject({ Name: "Dr Funmi Bello", Email: "funmi@eastgate.example", "How they know you": "Former boss" });
    expect(rows("tests")).toMatchObject({ "IELTS score": "7.5", "IELTS date": "14 August 2026" });
    expect(saidDate("2026-08")).toBe("2026-08");
  });
  it("keeps the answers few forms ask for at the end, and their story out of it", () => {
    const more = packOf(sheet({ first_language: "Igbo", proudest_achievement: "The map of our ward's drains", emergency_contact_name: "Ngozi Okafor" })).find((p) => p.id === "more")!;
    const all = more.cards.flatMap((c) => c.rows.map((r) => r.label));
    expect(all).toContain("First language");
    expect(all).toContain("Emergency contact name");
    expect(JSON.stringify(packOf(sheet({ proudest_achievement: "The map of our ward's drains" })))).not.toMatch(/ward's drains"|We moved the pumps/);
    expect(all).not.toContain("Legal first name"); // it has its place above
  });
  it("counts an essay in words and in letters, and says which papers aren't there", () => {
    expect(sizeOf(essay.text)).toEqual({ words: 7, letters: 37 });
    expect(missingPapers(sheet().files)).toEqual(["your transcript", "your degree certificate"]);
  });
});

describe("the files that go with it", () => {
  const get = (id: string, q: string) => GET(new NextRequest(`https://ivyward.test/api/applications/${id}/files?${q}`), { params: Promise.resolve({ id }) });
  beforeEach(() => {
    S.me = "ada";
    S.sheets = { "ada:a1": sheet() };
    S.db = { ...memoryDb({ documents: [{ id: "d1", user_id: "ada", storage_path: "ada/cv", filename: "Ada CV.pdf", mime_type: "application/pdf" }, { id: "d2", user_id: "bola", storage_path: "bola/cv", filename: "Bola.pdf", mime_type: "application/pdf" }] }), storage: { from: () => ({ download: async (path: string) => ({ data: new Blob([`file ${path}`]), error: null }) }) } };
  });
  it("gives the essay as a PDF, and a document as they added it", async () => {
    const e = await get("a1", "artifact=e1");
    expect([e.status, e.headers.get("content-type"), e.headers.get("content-disposition")]).toEqual([200, "application/pdf", 'attachment; filename="Statement of purpose.pdf"']);
    expect(Buffer.from(await e.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
    const d = await get("a1", "document=d1");
    expect([d.status, await d.text()]).toEqual([200, "file ada/cv"]);
  });
  // a dash from a word processor, or a name in another alphabet, used to stop the whole download
  it("keeps a file's own name, whatever letters it's in", async () => {
    S.db = { ...memoryDb({ documents: [{ id: "d1", user_id: "ada", storage_path: "ada/cv", filename: "CV – Ada’s own.pdf", mime_type: "application/pdf" }] }), storage: { from: () => ({ download: async () => ({ data: new Blob(["x"]), error: null }) }) } };
    const r = await get("a1", "document=d1");
    expect([r.status, r.headers.get("content-disposition")]).toEqual([200, `attachment; filename="CV - Ada's own.pdf"; filename*=UTF-8''CV%20%E2%80%93%20Ada%E2%80%99s%20own.pdf`]);
    expect(attachment("سيرة.pdf")).toBe("attachment; filename=\"document.pdf\"; filename*=UTF-8''%D8%B3%D9%8A%D8%B1%D8%A9.pdf");
    expect(attachment('My "best" CV.pdf')).toBe("attachment; filename=\"My best CV.pdf\"; filename*=UTF-8''My%20%22best%22%20CV.pdf");
    expect(attachment("Ada CV.pdf")).toBe('attachment; filename="Ada CV.pdf"');
  });
  it("only for a signed application of their own, and only what's in it", async () => {
    expect((await get("a1", "document=d2")).status).toBe(404);
    expect((await get("a1", "artifact=e2")).status).toBe(404);
    expect((await get("a2", "document=d1")).status).toBe(404); // not signed
    S.me = "bola";
    expect((await get("a1", "document=d1")).status).toBe(404);
    S.me = null;
    expect((await get("a1", "document=d1")).status).toBe(401);
  });
});
