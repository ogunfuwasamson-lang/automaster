import { describe, it, expect } from "vitest";
import { MonidError, inputSchemaFrom, monidFailure, settleRun, toUsd } from "@/lib/monid";
import { carLinks, eventLinks, flightLinks, plusDays, stayLinks, wallClock } from "@/lib/travel-links";

describe("Monid's answers", () => {
  it("reads costs in any unit it reports", () => {
    expect(toUsd({ value: 3000, unit: "MICRO_DOLLAR", currency: "USD" })).toBe(0.003);
    expect(toUsd({ value: 1.5, unit: "CENT", currency: "USD" })).toBe(0.015);
    expect(toUsd({ value: 0.01, unit: "DOLLAR", currency: "USD" })).toBe(0.01);
    expect(toUsd(null)).toBe(0);
  });

  it("returns the output of a completed run and its reported cost", () => {
    const r = settleRun(200, { runId: "r1", status: "COMPLETED", output: { offers: [1] }, providerResponse: { httpStatus: 200 }, billing: { reportedCost: { value: 10000, unit: "MICRO_DOLLAR" } } });
    expect(r).toEqual({ output: { offers: [1] }, costUsd: 0.01, runId: "r1" });
  });

  it("turns blocked, failed, timed-out and provider errors into errors", () => {
    expect(() => settleRun(200, { status: "BLOCKED", reason: "run cap" })).toThrow(/run cap/);
    expect(() => settleRun(200, { status: "FAILED" })).toThrow(MonidError);
    expect(() => settleRun(408, { status: "TIMED_OUT" })).toThrow(/too long/);
    expect(() => settleRun(404, { runId: "r", status: "COMPLETED", providerResponse: { httpStatus: 404 } })).toThrow(/provider answered 404/);
  });

  it("says plainly what went wrong on Monid's side", () => {
    expect(monidFailure(402, {}).message).toMatch(/wallet balance is too low/);
    expect(monidFailure(401, {}).message).toMatch(/API key was refused/);
    expect(monidFailure(410, {}).code).toBe("ENDPOINT_RETIRED");
  });

  it("reads an endpoint's input schema in either documented shape", () => {
    const flat = inputSchemaFrom({ inputSchema: { type: "object", properties: { origin: { type: "string" } }, required: ["origin"] } });
    expect(flat).toEqual({ schema: { type: "object", properties: { origin: { type: "string" } }, required: ["origin"] }, composite: false });
    const parts = inputSchemaFrom({ input: { body: { type: "object", properties: { q: { type: "string" } }, required: ["q"] }, queryParams: { type: "object", properties: {} }, pathParams: {} } });
    expect(parts?.composite).toBe(true);
    expect(Object.keys((parts!.schema.properties as object) ?? {})).toEqual(["body", "queryParams"]);
    expect(parts?.schema.required).toEqual(["body"]);
    expect(inputSchemaFrom({})).toBeNull();
  });
});

describe("search links for booking yourself", () => {
  it("fills in the trip, and refuses what isn't a real airport code or date", () => {
    const f = flightLinks({ from: "los", to: "yyz", date: "2027-08-28" });
    expect(f.map((l) => l.label)).toEqual(["Google Flights", "Skyscanner", "Kayak"]);
    expect(f[1].url).toBe("https://www.skyscanner.net/transport/flights/los/yyz/270828/?adultsv2=1&cabinclass=economy");
    expect(f[2].url).toBe("https://www.kayak.com/flights/LOS-YYZ/2027-08-28?sort=price_a");
    expect(flightLinks({ from: "Lagos", to: "YYZ", date: "2027-08-28" })).toEqual([]);
    const s = stayLinks({ city: "Toronto", near: "University of Toronto", checkin: "2027-08-28", checkout: plusDays("2027-08-28", 4) });
    expect(s[0].url).toContain("checkout=2027-09-01");
    expect(stayLinks({ city: "Toronto", checkin: "2027-09-01", checkout: "2027-08-28" })).toEqual([]);
    expect(carLinks({ airport: "BOS", from: "2027-08-28", to: "2027-09-04" })[0].url).toBe("https://www.kayak.com/cars/BOS/2027-08-28/2027-09-04");
    expect(eventLinks({ city: "Toronto", field: "Data science" })).toHaveLength(2);
  });
});

describe("a flight's times", () => {
  it("stay on the airport's own clock", () => {
    expect(wallClock("2027-08-26T13:40:00+01:00")).toBe("2027-08-26T13:40:00.000Z");
    expect(wallClock("2027-08-26 13:40")).toBe("2027-08-26T13:40:00.000Z");
    expect(wallClock("2027-08-27T07:45:00Z")).toBe("2027-08-27T07:45:00.000Z");
    for (const s of ["", "tomorrow", "2027-08-26", "2027-13-40T99:99"]) expect(wallClock(s)).toBeNull();
  });
});
