import "server-only";
import * as z from "zod/v4";
import type { Handler } from "./index";
import { admin } from "@/lib/supabase/admin";
import { research } from "@/lib/research";
import { runStructured } from "@/lib/llm";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { getProfile } from "@/lib/profile-store";
import { searchFields } from "@/lib/profile";
import { cityKeyOf, loadMove } from "@/lib/move-data";
import { destinationFor } from "@/lib/destinations";
import { arrivalSteps } from "@/lib/journey-steps";
import { moveOn } from "@/lib/move-switches";
import { monidReady } from "@/lib/monid";
import { callTool } from "@/lib/monid-agent";
import { eventLinks } from "@/lib/travel-links";
import type { MoveFacts } from "@/lib/move-types";

// the new city: a guide two weeks before they land (getting around, a SIM, a bank, groceries including food from
// home, places near campus, the student groups for people from their country), and every week through the first
// semester what's on (concerts, conferences in their field, career fairs, student and community events), free and
// cheap first. events come through Monid (Eventbrite, Google Events) once the key is set, else web search; they're
// filed by city and shared, so one search serves everyone moving there.

const http = (u: string) => (/^https?:\/\/\S+$/i.test(u.trim()) ? u.trim() : null);
const ISO = (s: string) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s).toISOString() : null);

const Events = z.object({
  events: z.array(z.object({ title: z.string(), starts_at: z.string(), venue: z.string(), url: z.string(), price_note: z.string(), kind: z.enum(["event", "career", "community"]), tags: z.array(z.string()) })),
});
const Guide = z.object({
  markdown: z.string(),
  community: z.array(z.object({ title: z.string(), url: z.string() })),
  places: z.array(z.object({ title: z.string(), venue: z.string(), url: z.string() })),
});

type Pick = { kind: "event" | "career" | "community" | "place"; title: string; starts_at: string | null; venue: string | null; url: string | null; price_note: string | null; tags: string[] };
async function file(city: string, source: string, picks: Pick[]) {
  const db = admin();
  let n = 0;
  // the shared list is unique by city, kind, title and time: a second sighting is ignored
  for (const p of picks) {
    const { error } = await db.from("city_picks").insert({ city, source, ...p, title: p.title.slice(0, 200), venue: p.venue?.slice(0, 200) ?? null, price_note: p.price_note?.slice(0, 80) ?? null, tags: p.tags.slice(0, 6).map((t) => t.toLowerCase().slice(0, 24)) });
    if (!error) n++;
  }
  return n;
}

// what's worth showing this applicant: their field's conferences and career events first, then student and
// community groups, then free things, then the rest (pure)
export function rankForThem(picks: Pick[], field: string): Pick[] {
  const f = field.toLowerCase().split(/[\s,/]+/).filter((w) => w.length > 3);
  const score = (p: Pick) => {
    const text = `${p.title} ${p.tags.join(" ")}`.toLowerCase();
    let s = 0;
    if (f.some((w) => text.includes(w))) s += 5;
    if (p.kind === "career" || /career|job|hiring|recruit|internship/.test(text)) s += 4;
    if (p.kind === "community" || /student|international|welcome|orientation|meetup|association/.test(text)) s += 3;
    if (/free|\$0|no charge/.test(`${p.price_note ?? ""} ${text}`)) s += 2;
    if (/concert|music|festival|museum|art|food|market/.test(text)) s += 1;
    return s;
  };
  return [...picks].sort((a, b) => score(b) - score(a) || (a.starts_at ?? "").localeCompare(b.starts_at ?? ""));
}

export const city: Record<string, Handler> = {
  "city.guide": async (job) => {
    if (!(await moveOn("city"))) return { skipped: "switched off" };
    const m = await loadMove(job.user_id);
    const d = m.destination;
    if (!d || d.status !== "accepted") return { skipped: "no accepted offer" };
    const town = m.settings?.city || d.city;
    if (!town) return { skipped: "no city" };
    const key = cityKeyOf(town, d.country)!;
    const dest = destinationFor(d.country);
    const nationality = m.citizenship ?? "";
    const found = await research({
      userId: job.user_id,
      agent: "city",
      jobId: job.id,
      system: "you research a city for an international student about to arrive. use the city's and the school's official pages and well-established local sources; report each fact with its page.",
      prompt: `${town}, ${d.country ?? ""}; school: ${d.school}; the student is from ${nationality || "abroad"}.
find: getting around (the transit card and any student discount), a SIM or eSIM for students, opening a bank account as an international student, groceries near ${d.school} (including shops with food from ${nationality || "home"}), the international student office and welcome events, the student association for students from ${nationality || "their country"} at ${d.school} or in ${town}, and places near campus a new student uses (library, health centre, gym).`,
      maxSearches: 3,
      maxFetches: 3,
    });
    const { output } = await runStructured({
      userId: job.user_id,
      agent: "city",
      jobId: job.id,
      tier: "cheap",
      promptVersion: "city-guide-v1",
      system: `write a city guide for a new international student in markdown, short sections: "Getting around", "Your phone", "Money and a bank account", "Groceries and food from home", "Near campus", "People like you" (the international office, the student association for their country, welcome events), "Registering" (from the steps given). facts only from the research, each with its link inline when the notes give one. plain words, no padding. also list the community groups and places the notes name, with their links ("" when there's none).`,
      prompt: `registration steps after arriving: ${arrivalSteps(d.country).slice(0, -1).map((a) => a.label).join("; ")}\nhealth: ${dest.health}\n\nresearch:\n${found.text.slice(0, 9000)}\n\nsources:\n${found.sources.slice(0, 20).join("\n")}`,
      schema: Guide,
      maxTokens: 4000,
      lessons: false,
    });
    const evidence = `${found.text}\n${found.sources.join("\n")}`;
    const real = (u: string) => (http(u) && evidence.includes(u) ? u : null);
    await file(key, "research", [...output.community.slice(0, 8).map((c) => ({ kind: "community" as const, title: c.title, starts_at: null, venue: null, url: real(c.url), price_note: null, tags: ["community"] })), ...output.places.slice(0, 12).map((p) => ({ kind: "place" as const, title: p.title, starts_at: null, venue: p.venue || null, url: real(p.url), price_note: null, tags: ["near campus"] }))]);
    const db = admin();
    const { data: plan } = await db.from("move_plans").select("facts").eq("application_id", d.id).maybeSingle();
    await db.from("move_plans").update({ facts: { ...((plan?.facts as MoveFacts) ?? {}), guide: { md: output.markdown.slice(0, 15_000), at: new Date().toISOString() } }, updated_at: new Date().toISOString() }).eq("application_id", d.id);
    await logEvent({ userId: job.user_id, actor: "agent:city", action: "city.guide_ready", applicationId: d.id, context: { city: key } });
    await notify({ userId: job.user_id, key: `city-guide:${d.id}`, kind: "info", title: `Your ${town} guide is ready`, body: "Getting around, a SIM, a bank account, groceries (including food from home), places near campus and the student groups for people from your country.", href: "/move#settle", actionLabel: "Read it", email: true }).catch(() => {});
    return { guide: true };
  },

  // every week from two weeks before they land: what's on, chosen for them
  "city.events": async (job) => {
    if (!(await moveOn("city"))) return { skipped: "switched off" };
    const m = await loadMove(job.user_id);
    const d = m.destination;
    if (!d || d.status !== "accepted") return { skipped: "no accepted offer" };
    const town = m.settings?.city || d.city;
    if (!town) return { skipped: "no city" };
    const key = cityKeyOf(town, d.country)!;
    const profile = await getProfile(job.user_id);
    const field = searchFields(profile).join(", ") || d.programme;
    const db = admin();
    // someone moving to the same city may already have had this week's search
    const since = new Date(Date.now() - 6 * 86_400_000).toISOString();
    const { count: fresh } = await db.from("city_picks").select("id", { count: "exact", head: true }).eq("city", key).in("kind", ["event", "career"]).gte("fetched_at", since);
    let filed = 0;
    if (!fresh) {
      const read = { schema: Events, promptVersion: "events-read-v1", instruction: "list up to 20 upcoming events in the next three weeks: title, start as an ISO date-time, venue, the event's link, the price as written (\"Free\" when free), kind (career for career fairs, hiring and recruiting events; community for student, cultural and diaspora groups; event for everything else) and a few tags (concert, conference, festival, sports, arts, food, free, student, tech...)." };
      const picks: Pick[] = [];
      if (monidReady()) {
        for (const [provider, endpoint, request] of [
          ["litescrape", "/eventbrite/search", `events in ${town}, ${d.country ?? ""} in the next three weeks: ${field}, career fairs, students, music, culture`],
          ["serpapi", "/google/events", `events in ${town} this month`],
        ] as const) {
          const r = await callTool({ userId: job.user_id, agent: "city", jobId: job.id, provider, endpoint, request, ttlHours: 24, read }).catch(() => null);
          for (const e of r?.data.events ?? []) picks.push({ kind: e.kind, title: e.title, starts_at: ISO(e.starts_at), venue: e.venue || null, url: http(e.url), price_note: e.price_note || null, tags: e.tags });
        }
      }
      if (!picks.length) {
        const found = await research({ userId: job.user_id, agent: "city", jobId: job.id, system: "you list upcoming events from event listings and official venue pages, each with its date and link.", prompt: `${town}, ${d.country ?? ""}: events in the next three weeks: conferences and meetups in ${field}, career fairs, student and international welcome events, concerts and festivals, free events.`, maxSearches: 2, maxFetches: 2 });
        const { output } = await runStructured({ userId: job.user_id, agent: "city", jobId: job.id, tier: "cheap", promptVersion: "events-research-v1", system: read.instruction + " only events the notes name with a date and a link.", prompt: `${found.text}\n\nsources:\n${found.sources.join("\n")}`, schema: Events, maxTokens: 3000, lessons: false });
        const evidence = `${found.text}\n${found.sources.join("\n")}`;
        for (const e of output.events) picks.push({ kind: e.kind, title: e.title, starts_at: ISO(e.starts_at), venue: e.venue || null, url: http(e.url) && evidence.includes(e.url) ? e.url : null, price_note: e.price_note || null, tags: e.tags });
      }
      filed = await file(key, monidReady() ? "monid" : "research", picks.filter((p) => p.title.trim() && p.starts_at && p.starts_at >= new Date().toISOString()));
    }
    const { data: upcoming } = await db.from("city_picks").select("kind, title, starts_at, venue, url, price_note, tags").eq("city", key).in("kind", ["event", "career", "community"]).gte("starts_at", new Date().toISOString()).lte("starts_at", new Date(Date.now() + 14 * 86_400_000).toISOString()).limit(60);
    const top = rankForThem((upcoming ?? []) as Pick[], field).slice(0, 8);
    if (!top.length) return { filed, shown: 0 };
    const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : "");
    const more = eventLinks({ city: town, field })[0];
    await notify({
      userId: job.user_id,
      key: `city-week:${d.id}:${new Date().toISOString().slice(0, 10)}`,
      kind: "info",
      title: `This week in ${town}: ${top.length} ${top.length === 1 ? "thing" : "things"} worth a look`,
      body: `${top.slice(0, 3).map((e) => `${e.title} (${fmt(e.starts_at)})`).join(", ")}${top.length > 3 ? ", and more" : ""}. Add any to your calendar from your plan.${more ? `\n\nMore: ${more.url}` : ""}`,
      rows: top.map((e) => ({ title: e.title, sub: [fmt(e.starts_at), e.venue, e.price_note].filter(Boolean).join(" · "), href: e.url ?? undefined })),
      href: "/move#city",
      actionLabel: "See this week",
      email: true,
    }).catch(() => {});
    await logEvent({ userId: job.user_id, actor: "agent:city", action: "city.week", applicationId: d.id, context: { city: key, filed, shown: top.length } });
    return { filed, shown: top.length };
  },
};
