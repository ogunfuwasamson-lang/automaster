// what may pass through the live browser (lib/live): never card details. The page is closed when it asks for them, and
// a card number typed anywhere is refused before it's stored. Pure, so it's tested.

export const PAY_OUTSIDE = "This page asks for card details, so the live browser closed before you typed any. Pay on the school's own site in your own browser. The agents check back and confirm the submission.";

// a payment card's number, alone or in a sentence: 13 to 19 digits that pass the check every card number passes
export function looksLikeCard(text: string): boolean {
  for (const m of text.matchAll(/(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g)) {
    const d = m[0].replace(/\D/g, "");
    if (!/^(4|5[1-5]|2[2-7]|3[4-7]|6|50)/.test(d) || /^(\d)\1+$/.test(d)) continue;
    let sum = 0;
    for (let i = 0; i < d.length; i++) {
      let n = +d[d.length - 1 - i];
      if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
      sum += n;
    }
    if (sum % 10 === 0) return true;
  }
  return false;
}
