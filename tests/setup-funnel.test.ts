import { describe, expect, it } from "vitest";
import { SETUP_ACTIONS, setupAction, setupFunnel } from "@/lib/setup-funnel";
import { SETUP } from "@/lib/setup-steps";

// review P5/G7: where people stop in setup, the required WhatsApp step included
describe("setup, screen by screen", () => {
  it("names each screen's event, and nothing else", () => {
    expect([1, 2, SETUP.matches, SETUP.whatsapp, SETUP.connect, SETUP.cards].map(setupAction)).toEqual(["setup.what", "setup.where", "setup.matches", "setup.whatsapp", "setup.connect", "setup.cards"]);
    expect(setupAction("done")).toBe("setup.done");
    expect(setupAction("skipped")).toBe("setup.skipped");
    for (const bad of [0, 7, "1", "whatever", null, undefined, { step: 1 }]) expect(setupAction(bad)).toBeNull();
    expect(SETUP_ACTIONS).toContain("whatsapp.linked");
  });
  it("counts who saw each screen and where each account stopped", () => {
    const ev = (user_id: string, ...steps: string[]) => steps.map((action) => ({ user_id, action }));
    const f = setupFunnel(
      ["a", "b", "c", "d", "e"],
      [
        ...ev("a", "setup.what", "setup.where", "setup.matches", "setup.whatsapp"), // stopped at WhatsApp
        ...ev("b", "setup.what", "setup.where", "setup.matches", "setup.whatsapp", "whatsapp.linked", "setup.connect", "setup.done"),
        ...ev("c", "setup.matches", "setup.whatsapp", "whatsapp.linked"), // came from the public matcher; linked, then left
        ...ev("d", "setup.what", "setup.skipped"),
        // e never opened setup; z isn't in the period
        ...ev("z", "setup.what"),
      ],
    );
    expect(f.accounts).toBe(5);
    expect(f.opened).toBe(4);
    expect(f.skipped).toBe(1);
    const row = (k: string) => f.rows.find((r) => r.key === k)!;
    expect([row("what").saw, row("matches").saw, row("whatsapp").saw, row("linked").saw, row("done").saw]).toEqual([3, 3, 3, 2, 1]);
    expect(row("whatsapp").stoppedHere).toBe(1);
    expect(row("linked").stoppedHere).toBe(1);
    expect(row("what").stoppedHere).toBe(1);
    expect(row("done").stoppedHere).toBe(0);
  });
});
