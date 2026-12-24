// scam shield: the signs of the scams that target international applicants (a "processing fee" to release a
// scholarship, an admission or visa "guaranteed" for a payment, a landlord abroad who wants a deposit before you see
// the room). a first, free pass over an email, a letter or a listing; anything that trips it is read again by the
// model (lib/scam-server) before the applicant is warned. pure, so it's tested.

export type ScamLevel = "high" | "medium" | "low";
export type ScamCheck = { level: ScamLevel; signals: string[] };

const PERSONAL_DOMAINS = /@(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|aol|proton|protonmail|icloud|me|mail|yandex|gmx|zoho)\.[a-z.]+\b/i;
const OFFICIAL_TALK = /\b(universit|college|admission|scholarship|bursary|grant|embassy|consulate|visa|immigration|ministry)/i;
const MONEY = /\b(fee|fees|payment|pay|deposit|transfer|charge|send money|amount of)\b/i;

type Rule = { strong: boolean; why: string; test: (t: string, from: string) => boolean };
const RULES: Rule[] = [
  {
    strong: true,
    why: "asks you to pay a fee to receive a scholarship, an admission or a visa",
    test: (t) => /\b(processing|registration|clearance|release|activation|handling|delivery|transfer|insurance|verification|approval)\s+(fee|charge|payment)/i.test(t) && /\b(scholarship|award|grant|admission|offer|visa|funds?)\b/i.test(t),
  },
  { strong: true, why: "wants payment by money transfer, gift cards or crypto", test: (t) => /\b(western union|moneygram|bitcoin|btc|usdt|crypto(currency)?|gift ?cards?|itunes card|steam card|google play card)\b/i.test(t) },
  { strong: true, why: "promises a guaranteed admission, visa or job", test: (t) => /\b(guarantee[ds]?|100\s?%)\s+(admission|visa|approval|scholarship|job|placement)/i.test(t) || /\b(admission|visa|approval)\s+(is\s+)?guaranteed\b/i.test(t) },
  { strong: true, why: "asks for bank details, a PIN, a password or a one-time code", test: (t) => /\b(bank (account|details|login)|pin|password|bvn|card number|cvv|one[- ]time (code|password)|otp)\b/i.test(t) && /\b(send|provide|share|confirm|enter|reply with)\b/i.test(t) },
  { strong: true, why: "asks you to pay an individual for a visa or an appointment", test: (t) => /\b(visa|embassy|consulate|appointment)\b[^.]{0,60}\b(agent|officer|contact person)\b[^.]{0,60}\b(pay|fee|transfer)\b/i.test(t) || /\bbuy\b[^.]{0,40}\b(visa )?appointment slot/i.test(t) },
  {
    strong: true,
    why: "asks for a deposit before you've seen the place, or for payment outside the booking site",
    test: (t) => /\b(deposit|first month|rent)\b[^.]{0,80}\b(before|without)\b[^.]{0,40}\b(view|viewing|seeing|visit|inspection)/i.test(t) || /\b(i am|i'm|we are)\s+(currently\s+)?(abroad|overseas|out of the country|on a mission|travell?ing)\b[^.]{0,120}\b(keys?|deposit|rent)\b/i.test(t) || /\b(off|outside)\s+(the\s+)?(airbnb|booking|platform|site|app)\b[^.]{0,60}\b(pay|transfer|deposit)/i.test(t),
  },
  { strong: false, why: "is sent from a personal email address, not a school's or a government's", test: (t, from) => PERSONAL_DOMAINS.test(from) && OFFICIAL_TALK.test(t) },
  { strong: false, why: "pushes you to pay quickly", test: (t) => /\b(within|in)\s+(12|24|48|72)\s+hours|\bimmediately\b|\burgent(ly)?\b|\bfinal (notice|warning|reminder)\b|\blast chance\b/i.test(t) && MONEY.test(t) },
  { strong: false, why: "says you've won something you may not have applied for, and mentions money", test: (t) => /\b(congratulations|you have been (selected|chosen|awarded)|you (have )?won)\b/i.test(t) && MONEY.test(t) && /\b(scholarship|award|grant|prize|lottery)\b/i.test(t) },
];

export function scamSignals(o: { text: string; from?: string | null; subject?: string | null }): ScamCheck {
  const t = `${o.subject ?? ""}\n${o.text}`.replace(/\s+/g, " ").slice(0, 20_000);
  const from = (o.from ?? "").toLowerCase();
  const hit = RULES.filter((r) => r.test(t, from));
  const strong = hit.filter((r) => r.strong).length;
  const level: ScamLevel = strong >= 2 || (strong >= 1 && hit.length >= 2) ? "high" : hit.length ? "medium" : "low";
  return { level, signals: hit.map((r) => r.why) };
}

// what the inbox's scam pass searches Gmail for (beyond the applicant's schools): money words near the words scams use
export const SCAM_QUERY = `newer_than:3d -in:trash -in:spam (scholarship OR admission OR "offer letter" OR visa OR accommodation OR apartment) ("processing fee" OR "western union" OR moneygram OR bitcoin OR "gift card" OR "release fee" OR "clearance fee" OR guaranteed OR "pay the deposit")`;

export type Reason = { words: string; title: string; body: string };
const flat = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();

// the reasons worth showing: each one points at words that really are in the message, once, the clearest first
export function realReasons(text: string, reasons: Reason[], most = 4): Reason[] {
  const all = flat(text);
  const seen: string[] = [];
  const out: Reason[] = [];
  for (const r of reasons) {
    const words = r.words.trim().replace(/^["'\u201c\u2018]+|["'\u201d\u2019.,;:]+$/g, "");
    const w = flat(words);
    if (w.length < 3 || !r.title.trim() || !all.includes(w) || seen.some((x) => x.includes(w) || w.includes(x))) continue;
    seen.push(w);
    out.push({ words, title: r.title.trim().replace(/\.$/, ""), body: r.body.trim().replace(/\.$/, "") });
    if (out.length === most) break;
  }
  return out;
}
