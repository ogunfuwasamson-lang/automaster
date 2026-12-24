// what's taken out of everything the phone sends to Ivyward: card numbers always, and the student's private numbers
// (the app's own native code does those again with the numbers it keeps, which this file never sees)

const luhn = (d: string) => {
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    sum += n;
  }
  return sum % 10 === 0;
};
// 13 to 19 digits, in groups or not, that check out as a card. an id ("7b0a3f52-0000-…") or a time in milliseconds isn't one
const CARDISH = /(?<![\w-])\d(?:[ -]?\d){12,18}(?![\w-])/g;

export function maskText(s: string, own: string[] = []): string {
  let out = s.replace(CARDISH, (m) => (luhn(m.replace(/\D/g, "")) ? "•••• card" : m));
  for (const v of own) {
    const flat = v.replace(/[^a-z0-9]/gi, "");
    if (flat.length < 5) continue;
    // however the page writes it: "B5001 7384", "b50017384"
    out = out.replace(new RegExp([...flat].join("[\\s.-]*"), "gi"), "•••••");
  }
  return out;
}
export function mask<T>(v: T, own: string[] = []): T {
  if (typeof v === "string") return maskText(v, own) as T;
  if (Array.isArray(v)) return v.map((x) => mask(x, own)) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mask(x, own)])) as T;
  return v;
}
