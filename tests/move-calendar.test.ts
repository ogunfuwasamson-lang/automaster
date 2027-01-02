import { beforeEach, describe, expect, it, vi } from "vitest";
import { movePlan, type MoveInput } from "@/lib/move-plan";
import { memoryDb } from "./support/memory-db";

// the move's dates on a student's own calendar. a day the school gave is its deadline; a day our plan worked out was put
// there as one too ("Housing applications close", on a day nothing closes), and that's an invented deadline
const store = vi.hoisted(() => ({ db: null as unknown as ReturnType<typeof memoryDb> }));
vi.mock("@/lib/supabase/admin", () => ({ admin: () => store.db }));
import { syncMoveDates } from "@/lib/move-calendar";

const input = (o: Partial<MoveInput> = {}): MoveInput => ({
  today: "2027-04-01", dest: { id: "a", school: "University of Leeds", programme: "MSc", country: "United Kingdom", city: "Leeds", status: "accepted", acceptBy: null, acceptedAt: "2027-03-20T10:00:00Z" },
  startDate: "2027-09-27", orientationDate: null, arriveBy: null, months: 12, usBlocked: false, passportExpiry: "2035-01-01", docs: new Set(), marks: new Set(),
  funding: { planned: true, awardsChecked: true, gapUsd: 0, hasWork: false, sponsorsAdded: 0, sponsorsSent: 0, sponsorsPledged: 0, waiverAsked: false },
  travel: { homeAirport: null, flightOptions: 0, cheapest: null, flightBooked: false, awaitingPayment: false, stayOptions: 0, pickup: null, pickupNote: null, housingDeadline: null, searching: false },
  settle: { packReady: false, guideReady: false, events: 0, careerReady: false }, practiced: false, visaAnswersReady: false, ...o,
});
const sync = (o: Partial<MoveInput> = {}) => syncMoveDates("u1", "a", "University of Leeds", movePlan(input(o)).tasks);
const rows = () => (store.db.tables.followups ?? []).map((r) => [r.title, r.deadline]);

describe("the move on their calendar", () => {
  beforeEach(() => void (store.db = memoryDb({ followups: [] })));
  it("calls a day a deadline only when the school gave it", async () => {
    await sync();
    expect(rows()).toEqual([
      ["Your plan: pay the deposit to University of Leeds", "2027-06-29"],
      ["Your plan: pay tuition to University of Leeds", "2027-09-13"],
      ["Your plan: book where you'll live, near University of Leeds", "2027-07-14"],
      ["Your plan: arrive and register at University of Leeds", "2027-09-27"],
      ["First day of classes: University of Leeds", "2027-09-27"],
    ]);
  });
  it("moves the same entry when the school's own day is known, and adds no second one", async () => {
    await sync();
    const base = input();
    await sync({ orientationDate: "2027-09-20", dest: { ...base.dest, acceptBy: "2027-04-30" }, travel: { ...base.travel, housingDeadline: "2027-05-31" } });
    expect(rows()).toEqual([
      ["Deposit due: University of Leeds", "2027-04-30"],
      ["Your plan: pay tuition to University of Leeds", "2027-09-13"],
      ["Housing applications close: University of Leeds", "2027-05-31"],
      ["Orientation: University of Leeds", "2027-09-20"],
      ["First day of classes: University of Leeds", "2027-09-27"],
    ]);
  });
});
