// what the agents did for the move, in plain words (redesign, 4 dec 2026): the move agents' recent events, each a
// line the applicant reads at a glance (what, a note, when), so the agents' work is visible without opening anything.
// events with nothing worth saying (a search starting, a setting saved) are left out. pure, so it's tested.

export type FeedEvent = { action: string; actor: string; context: Record<string, unknown> | null; created_at: string };
export type FeedLine = { what: string; note: string; when: string; href: string };

// the agents' actors whose events can show here, for the query
export const FEED_ACTORS = ["agent:planner", "agent:sponsor", "agent:visa", "agent:travel", "agent:city", "agent:scam", "agent:closer"];
export const FEED_ACTIONS = ["travel.found", "travel.price_drop", "travel.pay_link", "visa.prepared", "visa.refused", "funding.admit_scholarships", "email.drafted", "city.week", "city.guide_ready", "offer.facts_found", "sponsor.suggested", "scam.flagged", "move.started"];

const DRAFTS: Record<string, string> = {
  sponsor_request: "Wrote your email to someone you've worked with",
  sponsor_followup: "Wrote a follow-up to someone you've worked with",
  offer_decline: "Wrote a polite decline to the other school",
  deferral_request: "Wrote a request to start a term later",
  deposit_waiver: "Wrote a request to waive the deposit",
  payment_plan: "Wrote a request to pay tuition in parts",
  loci: "Wrote a letter of continued interest",
  aid_reconsideration: "Wrote a request for more aid",
  assistantship_inquiry: "Asked about assistantships, in a draft",
  scholarship_inquiry: "Wrote a scholarship enquiry",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const money = (p: unknown) => {
  const o = (p ?? {}) as { price?: number; currency?: string };
  return typeof o.price === "number" ? `${(o.currency ?? "USD").toUpperCase() === "USD" ? "$" : `${o.currency} `}${Math.round(o.price).toLocaleString("en-US")}` : null;
};
const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);

// "06:10" today, "Yesterday", else "2 Dec" (UTC, like the rest of the plan's dates)
export function whenLabel(at: string, now: Date): string {
  const d = new Date(at);
  const day = (t: Date) => t.toISOString().slice(0, 10);
  if (day(d) === day(now)) return d.toISOString().slice(11, 16);
  if (day(d) === day(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function feedLine(e: FeedEvent, now: Date, city: string): FeedLine | null {
  const c = e.context ?? {};
  const when = whenLabel(e.created_at, now);
  switch (e.action) {
    case "travel.found": {
      const flights = c.flights as { low?: unknown; count?: number } | undefined;
      const low = money(c.low ?? flights?.low);
      return low ? { what: `Found flights to ${city}, from ${low}`, note: "Your agents check fares every morning", when, href: "/move#travel" } : { what: `Filled in your flight search to ${city}`, note: "On the big booking sites, so one tap shows today's prices", when, href: "/move#travel" };
    }
    case "travel.price_drop": {
      const now_ = money({ price: c.now, currency: (c.currency as string) ?? "USD" });
      const was = money({ price: c.was, currency: (c.currency as string) ?? "USD" });
      return now_ ? { what: `A fare dropped to ${now_}`, note: was ? `It was ${was}` : "The lowest this week", when, href: "/move#travel" } : null;
    }
    case "travel.pay_link":
      return { what: "Made a payment link for your trip", note: "You pay on the provider's own page", when, href: "/move#travel" };
    case "visa.prepared":
      return { what: "Checked the visa steps, fees and documents", note: `From the official pages${n(c.fees) ? `: ${n(c.fees)} fee${n(c.fees) === 1 ? "" : "s"}, ${n(c.documents)} document${n(c.documents) === 1 ? "" : "s"}` : ""}`, when, href: "/move#visa" };
    case "visa.refused":
      return { what: "Read your visa letter and wrote what to do next", note: "It's on your plan", when, href: "/move#visa" };
    case "funding.admit_scholarships":
      return n(c.added) ? { what: `Found ${n(c.added)} scholarship${n(c.added) === 1 ? "" : "s"} for admitted students`, note: "With what each covers and when it closes", when, href: "/move#money" } : { what: "Looked for scholarships for admitted students", note: "Nothing new this time; they look again", when, href: "/move#money" };
    case "email.drafted": {
      const what = DRAFTS[String(c.purpose ?? "")];
      return what ? { what, note: "Waiting for you to read and send it", when, href: c.messageId ? `/messages?m=${String(c.messageId)}` : "/messages" } : null;
    }
    case "city.week":
      return n(c.shown) ? { what: `Picked ${n(c.shown)} thing${n(c.shown) === 1 ? "" : "s"} on in ${city} this week`, note: "Your field first, then career fairs and student groups", when, href: "/move#city" } : null;
    case "city.guide_ready":
      return { what: `Wrote your ${city} guide`, note: "Transit, a SIM, a bank and places near campus", when, href: "/move#settle" };
    case "offer.facts_found":
      return { what: "Read your offer on the school's pages", note: "Start date, costs and deadlines", when, href: "/move#money" };
    case "sponsor.suggested":
      return n(c.ideas) ? { what: `Suggested ${n(c.ideas)} place${n(c.ideas) === 1 ? "" : "s"} to ask for support`, note: "From your work history", when, href: "/move#money" } : null;
    case "scam.flagged":
      return { what: "Flagged an email that looks like a scam", note: "Read it with care before you reply or pay", when, href: "/messages" };
    case "move.started":
      return { what: `Started planning your move to ${city}`, note: "Money, the visa, travel and your first weeks", when, href: "/move" };
    default:
      return null;
  }
}

// the newest lines first, without repeats (a fare found twice in a day shows once)
export function feedLines(events: FeedEvent[], now: Date, city: string, limit = 5): FeedLine[] {
  const out: FeedLine[] = [];
  const seen = new Set<string>();
  for (const e of [...events].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const line = feedLine(e, now, city);
    if (!line || seen.has(line.what)) continue;
    seen.add(line.what);
    out.push(line);
    if (out.length >= limit) break;
  }
  return out;
}
