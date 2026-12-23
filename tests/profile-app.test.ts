import { describe, expect, it } from "vitest";
import { letterOf, toldIn } from "@/lib/app/you";

describe("the app's profile: where a story is told", () => {
  it("finds the essays whose current draft used it, once each, newest draft first", () => {
    const told = toldIn(["The night the servers died", "Leading the team"], [
      { essay: "e1", stories: ["The night the servers died"] },
      { essay: "e2", stories: ["the night the servers died ", "Leading the team"] },
      { essay: "e1", stories: ["The night the servers died"] },
      { essay: "e3", stories: ["Something never told here"] },
    ]);
    expect(told.get("The night the servers died")).toEqual(["e1", "e2"]);
    expect(told.get("Leading the team")).toEqual(["e2"]);
    expect([...told.values()].flat()).not.toContain("e3");
  });
});

describe("the app's profile: a referee's letter", () => {
  const bello = { name: "Dr Grace Bello", email: "bello@example.com" };
  it("says when they were asked, who's waiting, and where the thread is", () => {
    const l = letterOf(bello, [
      { id: "m2", thread_id: "t2", to_email: "bello@example.com", status: "sent", sent_at: "2026-12-19T09:00:00Z", threads: { application_id: "a2" } },
      { id: "m1", thread_id: "t1", to_email: "Bello@example.com", status: "sent", sent_at: "2026-12-18T09:00:00Z", threads: { application_id: "a1" } },
      { id: "m0", thread_id: "t0", to_email: "bello@example.com", status: "sent", sent_at: "2026-11-02T09:00:00Z", threads: { application_id: "dropped" } },
      { id: "m3", thread_id: "t2", to_email: "bello@example.com", status: "draft", sent_at: null, threads: { application_id: "a2" } },
      { id: "x", thread_id: "t9", to_email: "someone@example.com", status: "sent", sent_at: "2026-12-20T09:00:00Z", threads: { application_id: "a3" } },
    ], new Set(["a1", "a2", "a3"]), []);
    // the last time they were asked, the two open applications it was for, and the reminder waiting to go
    expect(l).toEqual({ in: false, asked: "2026-12-19T09:00:00Z", schools: 2, talk: "t2", draft: "m3" });
  });
  it("is in once a reference letter names them", () => {
    expect(letterOf(bello, [], new Set(), ["Letter from Dr Grace Bello, Eastgate University"])).toMatchObject({ in: true });
  });
  it("says nothing about someone who hasn't been asked", () => {
    expect(letterOf({ name: "Femi Adeyemi", email: null }, [], new Set(["a1"]), [])).toBeNull();
  });
});
