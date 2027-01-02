import type { School } from "@/lib/app/shared";

// what the agents are doing this minute, a line for each thing, from the jobs that are running or due. pure, so the
// wording is tested (tests/app-api.test.ts). no internal names: people read what is being done, never which agent
export type Work = { agent: string; task: string; status: string; applicationId?: string | null; round?: number | null; notes?: boolean };
export type WorkApp = { id: string; school: School; at?: number | null; of?: number | null; uploads?: number; live?: boolean };
export type AgentLine = { key: string; kind: "form" | "search" | "essay" | "check" | "money" | "read" | "mail" | "move" | "plan"; title: string; detail: string | null; school: School | null; href: string | null; watch: string | null };

const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

export function agentLines(work: Work[], apps: WorkApp[], places: string[] = []): AgentLine[] {
  const app = new Map(apps.map((a) => [a.id, a]));
  const out = new Map<string, AgentLine>();
  const put = (l: Omit<AgentLine, "school" | "href" | "watch"> & Partial<AgentLine>) => {
    if (!out.has(l.key)) out.set(l.key, { school: null, href: null, watch: null, ...l });
  };
  const running = [...work].sort((a, b) => Number(b.status === "running") - Number(a.status === "running"));
  const reading = running.filter((w) => w.agent === "recon" && w.task === "research_program").length;
  for (const w of running) {
    const a = w.applicationId ? (app.get(w.applicationId) ?? null) : null;
    const at = a ? { school: a.school, href: `/applications/${a.id}` } : {};
    const to = a ? ` for ${a.school.short}` : "";
    const id = a?.id ?? "all";
    switch (`${w.agent}.${w.task}`) {
      case "runner.run":
        put({ key: `form:${id}`, kind: "form", title: a ? `Filling in ${a.school.short}'s form` : "Filling in an application form", detail: a?.at && a.of ? `Page ${a.at} of ${a.of}` : a?.uploads ? `${n(a.uploads, "document")} uploaded` : w.status === "running" ? "Just started" : null, ...at, watch: a?.id ?? null });
        break;
      case "runner.find_portal":
      case "runner.find_form":
        put({ key: `form:${id}`, kind: "search", title: a ? `Finding ${a.school.short}'s application form` : "Finding an application form", detail: null, ...at });
        break;
      case "recon.discover":
      case "recon.discover_region":
        put({ key: "discover", kind: "search", title: "Looking for programmes that fit you", detail: places.length ? `In ${listed(places)}` : null, href: "/shortlist" });
        break;
      case "recon.research_program":
        put({ key: "reading", kind: "search", title: `Reading ${n(reading, "programme")}`, detail: "Deadlines, tests, fees and funding, on the schools' own pages", href: "/shortlist" });
        break;
      case "recon.scholarships":
      case "funding.awards":
      case "funding.sweep":
        put({ key: "awards", kind: "money", title: "Looking for scholarships you can win", detail: null, href: "/shortlist?view=scholarships" });
        break;
      case "strategist.plan":
        put({ key: `plan:${id}`, kind: "plan", title: a ? `Planning your ${a.school.short} application` : "Planning an application", detail: "What to say, and which stories carry it", ...at });
        break;
      case "writer.draft":
        put({ key: `essay:${id}`, kind: "essay", title: `${w.notes || (w.round ?? 1) > 1 ? "Redrafting" : "Writing"} an essay${to}`, detail: w.notes ? "With the change you asked for" : (w.round ?? 1) > 1 ? "After checking it" : null, ...at });
        break;
      case "redteam.review":
        put({ key: `check:${id}`, kind: "check", title: `Checking an essay${to}`, detail: "Every claim against your profile", ...at });
        break;
      case "closer.school_scholarships":
      case "closer.funding_plan":
      case "planner.scholarships":
        put({ key: `money:${id}`, kind: "money", title: a ? `Looking for funding at ${a.school.short}` : "Looking for funding", detail: null, ...at });
        break;
      case "closer.reference_requests":
        put({ key: `refs:${id}`, kind: "mail", title: `Writing to your referees${to}`, detail: "You read each one before it goes", ...at });
        break;
      case "intake.extract":
        put({ key: "docs", kind: "read", title: "Reading your documents", detail: "Your profile fills in as they go", href: "/documents" });
        break;
      case "system.inbox":
        put({ key: "inbox", kind: "mail", title: "Checking your email for schools", detail: null, href: "/messages" });
        break;
      case "admission.check":
      case "admission.read_letter":
        put({ key: `letter:${id}`, kind: "read", title: a ? `Reading ${a.school.short}'s decision` : "Reading a school's decision", detail: null, ...at });
        break;
      case "travel.search":
      case "travel.watch":
        put({ key: "travel", kind: "move", title: "Looking for flights and places to stay", detail: null, href: "/move#travel" });
        break;
      case "visa.prepare":
      case "visa.refusal":
        put({ key: "visa", kind: "move", title: w.task === "refusal" ? "Reading your visa decision" : "Preparing your visa answers", detail: null, href: "/move#visa" });
        break;
      case "city.events":
        put({ key: "city", kind: "move", title: "Finding events in your new city", detail: null, href: "/move#settle" });
        break;
      case "sponsor.draft":
      case "sponsor.suggest":
      case "sponsor.followup":
        put({ key: "sponsor", kind: "mail", title: "Writing to people who could help", detail: "You read each one before it goes", href: "/move#money" });
        break;
      case "practice.prepare":
        put({ key: "practice", kind: "plan", title: a ? `Preparing your ${a.school.short} interview practice` : "Preparing your interview practice", detail: null, ...at });
        break;
      default:
        if (w.agent === "planner") put({ key: "move", kind: "plan", title: "Planning your move", detail: null, href: "/move" });
        // the rest is housekeeping nobody needs to read about
    }
  }
  return [...out.values()];
}

export const listed = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
