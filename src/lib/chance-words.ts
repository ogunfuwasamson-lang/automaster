// likely, possible or ambitious: the words, and the shape of an answer. lib/chance works them out. on its own, so a page in
// the browser can say them without everything the judge reads
export type Band = "likely" | "possible" | "ambitious";
export const BAND: Record<Band, { word: string; means: string }> = {
  likely: { word: "Likely", means: "You meet what they ask, and nothing stands in the way." },
  possible: { word: "Possible", means: "You could get in. Something is close, or not certain." },
  ambitious: { word: "Ambitious", means: "They take few people, or ask for more than you have now." },
};
// met: fine. near: could go either way. short: below what they ask. todo: something the student still has to get.
// tell: something only the student can tell us. open: the school's pages don't say
export type State = "met" | "near" | "short" | "todo" | "tell" | "open";
export type Topic = "grades" | "english" | "test" | "money";
export interface Part {
  topic: Topic;
  state: State;
  title: string;
  detail: string | null;
  ask?: "grades" | "english" | "funding"; // the quick question that settles it (lib/sharpen), when it's theirs to answer
}
export interface Chance {
  band: Band | null; // null: not enough to say yet, and the line says what's missing
  line: string;
  few: boolean; // a school that takes few people, whatever their grades
  parts: Part[];
}
export type Counts = Record<Band, number>;
