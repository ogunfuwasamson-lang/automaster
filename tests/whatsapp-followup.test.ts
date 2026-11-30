import { describe, it, expect } from "vitest";
import { followupText, inWindow } from "@/lib/whatsapp-rules";
import type { Task } from "@/lib/today";

const task = (id: string, title: string, href = "/documents", minutes = 1): Task => ({ id, title, why: "Why it matters.", minutes, href, cta: "Go" });

describe("the follow-up with their next step", () => {
  it("asks for the CV in the chat, where a file they send is read", () => {
    const m = followupText(task("cv", "Upload your CV"), "Abebe");
    expect(m.key).toBe("followup:cv");
    expect(m.body).toBe("Hi Abebe, it's Ivyward. Your next step: upload your CV.\n\nWhy it matters.\n\nSend it here as a PDF, a Word file or a photo, with the caption *CV*. It takes about a minute. No CV? Reply *no cv* and I'll ask you a few questions instead.\n\nReply STOP to stop these messages.");
  });

  it("asks the quick questions in the chat", () => {
    expect(followupText(task("sharpen", "Answer 3 quick questions that sharpen your matches", "/dashboard#sharpen"), "Tigist").body).toContain("Reply *questions*");
    expect(followupText(task("sharpen", "One quick question that sharpens your matches", "/dashboard#sharpen"), "Mesfin").body).toContain("Reply *questions* and I'll ask it here. It's one tap.");
    expect(followupText(task("chapter:family", "Answer 5 quick questions: family", "/profile/chapters/family"), "").body.startsWith("Hi, it's Ivyward.")).toBe(true);
  });

  it("links to what only the website does, with a way to sign in", () => {
    const m = followupText(task("sign:abc", "Read and sign your University of Ghana application", "/applications/abc", 10), "Ada", "https://tryivyward.com");
    expect(m.key).toBe("followup:sign:abc");
    expect(m.body).toContain("Your next step: read and sign your University of Ghana application.");
    expect(m.body).toContain("It takes about 10 minutes: https://tryivyward.com/applications/abc\nNot signed in on this phone? Reply *link*.");
  });

  it("never mentions a price or promises an admission", () => {
    for (const t of [task("cv", "Upload your CV"), task("gmail", "Connect Gmail", "/settings"), task("transcript", "Add your transcript", "/documents", 2)]) {
      expect(followupText(t, "A").body).not.toMatch(/[₦$€£]|\bprice|admitted|guarantee/i);
    }
  });
});

describe("the 24-hour window", () => {
  const now = new Date("2026-11-30T08:00:00Z");
  it("is open within a day of their last message, with a margin", () => {
    expect(inWindow("2026-11-29T12:04:00Z", now)).toBe(true);
    expect(inWindow("2026-11-29T08:10:00Z", now)).toBe(false); // 23h50m ago: too close to the end
    expect(inWindow(null, now)).toBe(false);
  });
});
