// the deck for setup's last screen ("a few things only you know", app/onboarding): at most ten cards, the ones the
// agents need most when they fill a school's form, from the same cards the chat panel and the profile ask
// (lib/cards). pure, so the order is tested.
//
// order: a school that's already waiting on an answer, then the form facts nothing in a CV or transcript gives
// (name exactly as on the passport, birth date, phone, address, visa history, how it's paid for, who to call, the
// declarations), then the facts that sharpen matches and funding, then the rest of the quick form chapters. the
// optional background chapter (ethnicity, religion and the like) is never in it: those are for the profile, where
// people choose to answer them.

export const DECK_MAX = 10;
// answer at least this many of a full set and the screen moves on to the next set (founder, 10 dec 2026); fewer, and
// setup ends there: whoever is skipping most cards has had enough for now
export const NEXT_SET_AT = 6;

export function wantsNextSet(answered: number, setSize: number): boolean {
  return setSize >= DECK_MAX && answered >= NEXT_SET_AT;
}

// the details every portal asks for that documents don't give, most needed first (lib/portal-fields keys)
export const SETUP_PRIORITY = [
  "legal_first_name",
  "legal_last_name",
  "date_of_birth",
  "phone",
  "address_line1",
  "city",
  "country",
  "previous_visa_refusal",
  "funding_source",
  "emergency_contact_name",
  "emergency_contact_phone",
  "disciplinary_history",
  "criminal_history",
] as const;

// never on the setup deck: the optional background chapter
export const SETUP_SKIP_CHAPTERS = new Set(["background"]);

export interface DeckDetail<T> {
  key: string; // the portal-details key
  chapter: string; // the chapter's id
  card: T;
}

// exclude: cards already shown this visit, answered or skipped (a skip isn't saved, so it would come straight back)
export function orderDeck<T extends { id: string | null }>(
  parts: { portal: T[]; sharpen: T[]; details: DeckDetail<T>[] },
  limit: number = DECK_MAX,
  exclude: ReadonlySet<string> = new Set(),
): T[] {
  const max = Math.max(0, Math.min(Math.floor(limit), DECK_MAX));
  const out: T[] = [];
  const seen = new Set<string>(exclude);
  const add = (c: T) => {
    const id = c.id ?? "";
    if (out.length >= max || !id || seen.has(id)) return;
    seen.add(id);
    out.push(c);
  };
  const details = parts.details.filter((d) => !SETUP_SKIP_CHAPTERS.has(d.chapter));
  const byKey = new Map(details.map((d) => [d.key, d]));
  parts.portal.forEach(add);
  for (const k of SETUP_PRIORITY) {
    const d = byKey.get(k);
    if (d) add(d.card);
  }
  parts.sharpen.forEach(add);
  details.forEach((d) => add(d.card));
  return out;
}
