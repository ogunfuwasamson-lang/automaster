import type { Look } from "@/lib/app/looks";
import type { StageId } from "@/lib/journey-map";

// the pictures on the signed-in home page, and the colour each one fades into. they're the phone apps' own drawings
// (ivyward-ios, Shared/Tone.swift), so a school looks the same on the website and in the app. pure: the files are in
// public/site/home

const AT = "/site/home";

type Art = { file: string; sky: string; light?: boolean };
// waterfront is the row of harbour houses, bellhouse the pink chapel
export const ART: Record<Look, Art> = {
  clocktower: { file: "kingsbridge", sky: "#0534a8" },
  blocks: { file: "halden", sky: "#b23401" },
  spire: { file: "corran", sky: "#02553d" },
  temple: { file: "ashby", sky: "#d58a00", light: true }, // bright gold: its words are dark
  gothic: { file: "rivenhall", sky: "#471493" },
  dome: { file: "eastmere", sky: "#006270" },
  observatory: { file: "northfield", sky: "#041346" },
  lighthouse: { file: "harbourview", sky: "#025e9a" },
  waterfront: { file: "norrvik", sky: "#224865" },
  bellhouse: { file: "garran", sky: "#a53362" },
};

// pictures that aren't a school: the agents asleep and awake, a day with nothing to do, the city they're moving to
export type Scene = "asleep" | "house" | "gate" | "city";
export const SCENES: Record<Scene, Art> = {
  asleep: { file: "asleep", sky: "#02093b" },
  house: { file: "house", sky: "#02093b" },
  gate: { file: "gate", sky: "#7daae2", light: true },
  city: { file: "city", sky: "#26257e" },
};

// the same house behind the agents' own box on the page: no moon, because words lie over that part of the sky
export const NIGHT = `${AT}/scene/night.webp`;

export type Backdrop = { look: Look } | { scene: Scene };
export type Picture = { tall: string; wide: string; sky: string; light: boolean };
export function pictureOf(b: Backdrop): Picture {
  const scene = "scene" in b;
  const a = scene ? SCENES[b.scene] : ART[b.look];
  return { tall: `${AT}/${scene ? "scene" : "land"}/${a.file}.webp`, wide: `${AT}/wide/${a.file}.webp`, sky: a.sky, light: !!a.light };
}

export const crestOf = (look: Look) => `${AT}/crest/${ART[look].file}.webp`;

export const THINGS = ["book", "calendar", "cap", "card", "chat", "coins", "docs", "envelope", "gift", "handset", "idcard", "magnifier", "medal", "mic", "passport", "pen", "plane", "postbox", "suitcase"] as const;
export type Thing = (typeof THINGS)[number];
export const thingOf = (t: Thing) => `${AT}/thing/${t}.webp`;

// the object beside something the student can do, by what kind of thing it is (the same ones the apps show)
export function thingFor(kind: string): Thing {
  switch (kind) {
    case "decide":
      return "postbox";
    case "sign":
    case "approve":
      return "pen";
    case "ask":
    case "sharpen":
      return "chat";
    case "run":
      return "handset";
    case "draft":
    case "gmail":
    case "mail":
      return "envelope";
    case "cv":
    case "transcript":
    case "doc":
    case "setup":
      return "docs";
    case "basics":
    case "chapter":
      return "idcard";
    case "story":
      return "book";
    case "practice":
      return "mic";
    case "report":
    case "calendar":
      return "calendar";
    case "award":
      return "medal";
    case "money":
    case "credits":
      return "coins";
    case "offer":
      return "cap";
    case "move":
    case "travel":
      return "suitcase";
    case "visa":
      return "passport";
    default:
      return "card";
  }
}

// the road: ten stops on a computer; on a phone they're five steps and one stretch of the picture
export const STEPS = ["Shortlist", "Apply", "A yes", "Visa", "First day"] as const;
export const STOPS: { id: StageId; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "shortlist", label: "Shortlist" },
  { id: "apply", label: "Applications" },
  { id: "submitted", label: "Submitted" },
  { id: "admitted", label: "Admitted" },
  { id: "funding", label: "Funding" },
  { id: "visa", label: "Visa" },
  { id: "fees", label: "School fees" },
  { id: "travel", label: "Travel" },
  { id: "arrival", label: "First day" },
];
// at: where they are, in their words. then: this stop, said as the next one
type Stretch = { step: number; picture: string; at: string; then: string; side: "left" | "right" };
const road = (file: string) => `${AT}/road/${file}.webp`;
const ROAD: Record<StageId, Stretch> = {
  profile: { step: 0, picture: road("shortlist"), at: "You're at the start", then: "your profile", side: "right" },
  shortlist: { step: 0, picture: road("shortlist"), at: "You're at your shortlist", then: "your shortlist", side: "right" },
  apply: { step: 1, picture: road("apply"), at: "You're writing and signing", then: "your first application", side: "left" },
  submitted: { step: 1, picture: road("submitted"), at: "You're sending the first one", then: "sending it", side: "right" },
  admitted: { step: 2, picture: road("admitted"), at: "You're waiting for a yes", then: "a yes", side: "left" },
  funding: { step: 2, picture: road("admitted"), at: "You have a yes", then: "your funding", side: "left" },
  visa: { step: 3, picture: road("visa"), at: "You're at your visa", then: "your visa", side: "right" },
  fees: { step: 3, picture: road("visa"), at: "You're at your school fees", then: "your school fees", side: "right" },
  travel: { step: 3, picture: road("travel"), at: "You're at your travel", then: "your travel", side: "left" },
  arrival: { step: 4, picture: road("arrival"), at: "You're nearly there", then: "your first day", side: "right" },
};
// null: every stop is done
export function roadAt(stage: StageId | null): { step: number; stop: number; picture: string; at: string; next: string | null; side: "left" | "right" } {
  if (!stage) return { step: STEPS.length, stop: STOPS.length, picture: ROAD.arrival.picture, at: "You made it", next: null, side: "right" };
  const stop = STOPS.findIndex((s) => s.id === stage), r = ROAD[stage], after = STOPS[stop + 1];
  return { step: r.step, stop, picture: r.picture, at: r.at, next: after ? ROAD[after.id].then : null, side: r.side };
}
