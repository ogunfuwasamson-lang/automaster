// does this applicant need a student visa for this country? An answer on an official form, so it's given only when it's
// certain, and left for them to answer otherwise. Countries are compared by their code: "United Kingdom" and "United
// States", or "Austria" and "Australia", start with the same letters. Pure, so it's tested.

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, "and").replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").replace(/^the /, "").trim();

// what people write that isn't the country's name in the standard list: short names, and what a citizen is called
const ALSO: Record<string, string> = {
  GB: "uk|u k|great britain|britain|england|scotland|wales|northern ireland|british|english|scottish|welsh",
  US: "us|u s|usa|u s a|united states of america|america|american",
  AE: "uae|emirati", KR: "korea|republic of korea|korean|south korean", TR: "turkey|turkiye|turkish", CZ: "czech republic|czechia|czech", HK: "hong kong|hong kong sar", MO: "macau|macao",
  CI: "ivory coast|cote d ivoire|cote divoire|ivorian", CD: "dr congo|drc|democratic republic of the congo|congolese drc", CG: "republic of the congo|congo brazzaville", MM: "burma|myanmar|burmese", SZ: "swaziland|eswatini|swazi", CV: "cape verde|cabo verde", MK: "macedonia|north macedonia", PS: "palestine|palestinian", RU: "russian federation|russia|russian", VN: "viet nam|vietnam|vietnamese", LA: "laos|lao", IR: "iran|iranian", SY: "syria|syrian", BO: "bolivia|bolivian", VE: "venezuela|venezuelan", TZ: "tanzania|tanzanian", MD: "moldova|moldovan", TW: "taiwan|taiwanese",
  NG: "nigerian", GH: "ghanaian", KE: "kenyan", ET: "ethiopian", UG: "ugandan", RW: "rwandan", EG: "egyptian", ZA: "south african", CM: "cameroonian", SN: "senegalese", MA: "moroccan", TN: "tunisian", DZ: "algerian", ZW: "zimbabwean", ZM: "zambian", BW: "botswanan|motswana", NA: "namibian", MW: "malawian", MZ: "mozambican", AO: "angolan", SL: "sierra leonean", LR: "liberian", GM: "gambian", BJ: "beninese", TG: "togolese", NE: "nigerien", ML: "malian", SD: "sudanese", SS: "south sudanese", SO: "somali", MU: "mauritian", BF: "burkinabe", ER: "eritrean", GN: "guinean", BI: "burundian", LS: "basotho", LY: "libyan", TD: "chadian", GA: "gabonese", MG: "malagasy", MR: "mauritanian",
  IN: "indian", PK: "pakistani", BD: "bangladeshi", LK: "sri lankan", NP: "nepali|nepalese", CN: "chinese", JP: "japanese", SG: "singaporean", MY: "malaysian", ID: "indonesian", PH: "filipino|filipina|philippine", TH: "thai", KH: "cambodian", MN: "mongolian", KZ: "kazakh|kazakhstani", UZ: "uzbek", KG: "kyrgyz", TJ: "tajik", AF: "afghan", IQ: "iraqi", JO: "jordanian", LB: "lebanese", SA: "saudi|saudi arabian", QA: "qatari", KW: "kuwaiti", OM: "omani", BH: "bahraini", YE: "yemeni", IL: "israeli", AZ: "azerbaijani", AM: "armenian", GE: "georgian",
  CA: "canadian", MX: "mexican", BR: "brazilian", AR: "argentinian|argentine", CL: "chilean", CO: "colombian", PE: "peruvian", EC: "ecuadorian", UY: "uruguayan", PY: "paraguayan", JM: "jamaican", TT: "trinidadian", GT: "guatemalan", HN: "honduran", SV: "salvadoran", NI: "nicaraguan", CR: "costa rican", PA: "panamanian", CU: "cuban", DO: "dominican republic", HT: "haitian", AU: "australian", NZ: "new zealander",
  IE: "irish", FR: "french", DE: "german", NL: "dutch|holland", BE: "belgian", ES: "spanish", PT: "portuguese", IT: "italian", CH: "swiss", AT: "austrian", SE: "swedish", NO: "norwegian", DK: "danish", FI: "finnish", PL: "polish", GR: "greek", RO: "romanian", BG: "bulgarian", HU: "hungarian", HR: "croatian", SI: "slovenian", SK: "slovak", LT: "lithuanian", LV: "latvian", EE: "estonian", LU: "luxembourgish", MT: "maltese", CY: "cypriot", IS: "icelandic", UA: "ukrainian", RS: "serbian", AL: "albanian", BA: "bosnian", BY: "belarusian",
};

let names: Map<string, string> | null = null;
function table(): Map<string, string> {
  if (names) return names;
  const m = new Map<string, string>();
  const dn = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (const a of letters)
    for (const b of letters) {
      // codes that aren't a country (EU, UN, test codes), or an old code for one that has another
      if (/^(EU|EZ|UN|X.|Q[M-Z]|Z[ZR]|A[AC]|UK|DD|SU|YU|FX|BU|TP|AN|CS|NT|HV|DY|RH|VD|YD|NH|CT|NQ|PU|PZ|WK|JT|MI|PC|FQ)$/.test(a + b)) continue;
      const n = dn.of(a + b);
      if (n && !m.has(fold(n))) m.set(fold(n), a + b);
    }
  for (const [iso, list] of Object.entries(ALSO)) for (const x of list.split("|")) m.set(x, iso);
  return (names = m);
}

// "Nigeria", "Nigerian" or "NG" -> NG; null when it isn't one country we recognise
export function countryIso(text: string | null | undefined): string | null {
  const t = (text ?? "").trim();
  if (/^[A-Z]{2}$/.test(t) && [...table().values()].includes(t)) return t;
  return table().get(fold(t)) ?? null;
}

// two places, by code: true or false when both are known, null when either isn't
export function sameCountry(a: string | null | undefined, b: string | null | undefined): boolean | null {
  const [x, y] = [countryIso(a), countryIso(b)];
  return x && y ? x === y : null;
}

// citizens of these study in each other's countries without a visa
const EUROPE = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH".split(" "));
const FREE = [new Set(["GB", "IE"])];
// neighbours with rules of their own, where the honest answer depends on the wording: theirs to give
const ASK = [new Set(["US", "CA"]), new Set(["AU", "NZ"]), new Set(["IN", "NP"]), new Set("AE SA QA KW BH OM".split(" ")), new Set("BJ BF CV CI GM GH GN GW LR ML NE NG SN SL TG".split(" ")), new Set("KE UG RW TZ BI SS CD".split(" ")), new Set(["CN", "HK", "MO", "TW"])];

export function needsVisa(who: { citizenship?: string | null; otherCitizenship?: string | null; residence?: string | null }, country: string | null | undefined): "Yes" | "No" | null {
  const there = countryIso(country);
  if (!there || !who.citizenship?.trim()) return null;
  const passports = [who.citizenship, who.otherCitizenship].filter((c): c is string => !!c?.trim()).map(countryIso);
  const both = (g: Set<string>, p: string | null) => !!p && g.has(p) && g.has(there);
  if (passports.some((p) => p === there || both(EUROPE, p) || FREE.some((g) => both(g, p)))) return "No";
  // a passport we can't place, a neighbour with its own rules, or someone who already lives there (they may hold a
  // status that lets them study)
  if (passports.some((p) => !p || ASK.some((g) => both(g, p)))) return null;
  if (countryIso(who.residence) === there) return null;
  return "Yes";
}
