// what one run on the phone asks of the app besides the school's page (host.ts): Ivyward's server, the student, and the
// screens. every call is a message the app answers later, so the same engine file works on iPhone and on Android
import type { PhoneHost } from "./host";

// a question only the student can answer, or a step only they may take
export type Ask =
  // answers the profile doesn't have, with the school's own choices
  | { kind: "questions"; items: { id: string; question: string; options: string[] }[] }
  // everything is filled in: read the answers, then go to the school's Submit button
  | { kind: "review"; pages: Page[]; problem?: string }
  // "ask me before each page"
  | { kind: "page"; page: Page; next: string }
  // the school's site went somewhere that isn't its application
  | { kind: "site"; host: string }
  // these three are done in the school's page itself; the app keeps the card up until the engine says it's over
  | { kind: "check" }
  | { kind: "payment" }
  | { kind: "signin" }
  // nothing else worked: the step is in front of them
  | { kind: "stuck"; note: string };
export type Reply = { yes: boolean; answers?: { id: string; answer: string | null }[] };

// one box of the school's form, as the app's own readable list shows it
export interface Box {
  id: string;
  label: string;
  kind: string; // text, email, date, select, radio, checkbox, file...
  value: string;
  // yours: the student fills this one (a passport number, or something they typed themselves)
  state: "todo" | "now" | "done" | "yours";
}
export interface Page {
  title: string;
  url: string;
  boxes: Box[];
  at?: number; // "step 3 of 7", when the school's page says so
  of?: number;
}

export type Show =
  | { kind: "phase"; text: string; state: "working" | "yours" | "waiting" | "paused" }
  | { kind: "page"; page: Page; done: number; answered: number }
  | { kind: "box"; id: string; value: string; state: Box["state"]; answered: number }
  // the ink ring moves to this box in the school's page
  | { kind: "look"; frame: string; selector: string }
  | { kind: "code"; school: string; email: string; on: boolean }
  | { kind: "asked"; on: false } // the step in the page is over: put its card away
  | { kind: "end"; how: "sent" | "cloud" | "computer" | "yours" | "later" | "stopped"; note: string };

// a box only the student may answer
export interface SecretBox {
  frame: string;
  id: string;
  label: string;
  type: string;
  // number: a passport or id number, a pin. the app types it into the page itself and keeps it to itself
  // the others go back to the engine, which knows how to work a calendar or a list: date as 2031-08-14, choice as one of
  // the options, signature and text as written
  kind: "number" | "date" | "choice" | "signature" | "text";
  options?: string[];
}
export interface SecretReply {
  filled: string[]; // the boxes the app typed into itself
  say: { id: string; value: string }[]; // answers for the engine to put in
}

export interface PhoneApp extends PhoneHost {
  // Ivyward's server, as the signed-in student. the app itself takes private numbers out of everything sent here
  api(path: string, o?: { method?: string; body?: unknown }): Promise<{ status: number; body: unknown }>;
  // fetches one of the student's files and keeps it: only a name for it comes back
  fetchFile(path: string): Promise<{ handle: string; name: string; mime: string }>;
  ask(q: Ask): Promise<Reply>;
  // what agents never answer: a passport's number and dates, an id number, a signature. the app takes them from the
  // phone's own safe, or asks. a number is typed into the page by the app: the engine and the server never see it
  secret(host: string, boxes: SecretBox[]): Promise<SecretReply>;
  // the school's own Submit button, lit up for the student to press. false: they didn't
  press(target: { frame: string; selector?: string; x?: number; y?: number }): Promise<boolean>;
  show(e: Show): void;
}
