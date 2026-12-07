import { describe, expect, it } from "vitest";
import { redact } from "@/lib/redact";

// review S7: operator alert emails carried raw error text, which can hold an applicant's email or phone number
describe("redact: personal details out of operator alerts", () => {
  it("hides email addresses", () => {
    expect(redact("duplicate key: ada.obi+test@example.co.uk already exists")).toBe("duplicate key: [email] already exists");
  });
  it("hides phone numbers written the usual ways", () => {
    for (const p of ["+234 801 234 5678", "+2348012345678", "(555) 123-4567", "0801-234-5678", "+44 20 7946 0958"]) {
      expect(redact(`call ${p} now`), p).toBe("call [phone] now");
    }
  });
  it("keeps dates, times, ids, durations and stack line numbers", () => {
    for (const s of ["deadline 2026-12-07", "at 2026-12-07T10:00:00.000Z", "job 3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90", "took 1765100000000 ms", "at handle (/app/.next/server/chunks/123.js:45:67)", "status 503", "retry in 30 s"]) {
      expect(redact(s), s).toBe(s);
    }
  });
  it("hides secret-looking query values, bearer tokens and IP addresses", () => {
    expect(redact("GET /api/mail/push?token=abc123def456&x=1")).toBe("GET /api/mail/push?token=[hidden]&x=1");
    expect(redact("Authorization: Bearer sk-ant-abcdefghijklmnop")).toBe("Authorization: Bearer [hidden]");
    expect(redact("from 102.89.34.7")).toBe("from [ip]");
  });
});
