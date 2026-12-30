import { countryOf } from "@/lib/country-codes";

// what to call someone, worked out from a full name. in much of the world the first word isn't it: family names come first
// in Vietnam, China and Korea, French-speaking schools write DIALLO Mamadou, "Md." and "K." only start a name, and Abdul
// belongs with the word after it. when it can't tell, it says nothing: a greeting without a name is never wrong. pure

const set = (s: string) => new Set(s.split(" "));
// family names nobody is called by, wherever the country isn't known
const FAMILY = set("nguyen tran pham huynh hoang phan dang bui truong trinh zhang wang chen huang zhao zhou zheng xu zhu guo xie deng xiao feng jiang ouyang");
const VIETNAMESE = set("nguyen tran pham huynh phan dang bui truong trinh");
// family names that are somebody's own name elsewhere, so they only count for a student from there
const LOCAL: Record<string, Set<string>> = {
  VN: set("le vu vo do ho ngo duong ly dinh dao doan luong mai to ta cao chu lam luu ha tang thai quach kieu vuong tong lai"),
  CN: set("li liu yang wu sun hu gao lin he luo song liang tang han cao peng zeng tian dong yuan pan yu jiang cai du ye cheng wei su lu ding ren shen yao lu fu zhong jin cui tan wei fan fang shi yin hao kong bai dai lai wan mao long duan hou shao meng qin qiu gu lei he xia"),
  KR: set("kim lee yi park pak choi choe jung jeong chung kang cho jo yoon yun jang chang lim im han oh seo suh shin sin kwon hwang ahn an song ryu yoo yu hong jeon ko go moon mun son bae baek heo hur nam noh roh ha joo"),
  JP: set("sato suzuki takahashi tanaka ito watanabe yamamoto nakamura kobayashi kato yoshida yamada sasaki yamaguchi matsumoto inoue kimura hayashi shimizu saito mori abe ikeda hashimoto ishikawa ogawa okada goto hasegawa fujita murakami kondo ishii sakamoto endo aoki"),
  HU: set("nagy kovacs toth szabo horvath varga kiss molnar nemeth farkas balogh papp takacs juhasz lakatos meszaros olah racz fekete szilagyi"),
  KH: set("sok chea chan heng lim keo ly ung seng chhay kong mao meas"),
};
LOCAL.TW = LOCAL.HK = LOCAL.MO = LOCAL.SG = set([...LOCAL.CN].join(" ") + " lee tan lim ng wong chan cheung leung lau kwok hsu hsieh tsai cheng lai yeh chiu ho tsang yip");
// where the family name is usually written first, so a name we don't know either end of is left alone
const FIRST = set("VN CN KR JP HU KH TW HK MO");

const TITLE = /^(mr|mrs|ms|miss|mstr|dr|prof|engr|barr|chief|rev|pastor|alhaji|hajia|md|mohd|muhd|mhd|mst|mosa?mmat|sk|sh)\.?$/i;
const INITIAL = /^(\p{L}\.)+\p{L}?$|^\p{L}$/u;
const plain = (w: string) => w.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();
const loud = (w: string) => w.replace(/[^\p{L}]/gu, "").length > 2 && w === w.toUpperCase() && w !== w.toLowerCase();
// ADA and ada are both Ada; McKay and Nguyễn stay as they're written
const cased = (w: string) => (loud(w) || w === w.toLowerCase() ? w.toLowerCase().replace(/(^|[-' ])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : w);

export type NameParts = { given: string | null; family: string | null };
type Split = NameParts & { by: "comma" | "capitals" | "family first" | "family last" | "one word" | "unsure" };

function split(full: string | null | undefined, country?: string | null): Split {
  const unsure: Split = { given: null, family: null, by: "unsure" };
  const text = (full ?? "").trim().replace(/\s+/g, " ");
  const comma = /^([^,]+), (.+)$/.exec(text); // "Okafor, Ada"
  if (comma && !TITLE.test(comma[2]!)) return { given: comma[2]!, family: comma[1]!, by: "comma" };
  const whole = text.split(" ").filter(Boolean);
  const start = whole.findIndex((w) => !TITLE.test(w) && !INITIAL.test(w));
  if (start < 0) return unsure;
  const w = whole.slice(start).filter((x) => !/^(jr|sr|ii|iii|iv)\.?$/i.test(x));
  const [first, last] = [w[0]!, w.at(-1)!];
  if (w.length === 1) return { given: first, family: null, by: "one word" };
  if (loud(first) && !loud(last)) {
    const n = w.findIndex((x) => !loud(x));
    return { given: w.slice(n).join(" "), family: w.slice(0, n).join(" "), by: "capitals" };
  }
  const iso = country ? (countryOf(country)?.iso ?? null) : null;
  const known = (x: string) => FAMILY.has(plain(x)) || !!(iso && LOCAL[iso]?.has(plain(x)));
  if (known(first) && known(last)) return unsure;
  if (known(first)) return { given: w.slice(1).join(" "), family: first, by: "family first" };
  if (!known(last) && iso && FIRST.has(iso)) return unsure;
  return { given: w.slice(0, -1).join(" "), family: last, by: "family last" };
}

/** The given and family names in a full name, or nothing for the ones that can't be told apart. */
export function nameParts(full: string | null | undefined, country?: string | null): NameParts {
  const { given, family } = split(full, country);
  return { given, family };
}

const JOINS = /^(ul|ur|al|el|ud|us|un|uz|e)$/i;
// an answer typed where the name goes ("ok", "yes", "how do I apply?"): greeting someone with it is worse than no name.
// words that are somebody's name (Can, My, An, Will) stay out of it
const ANSWER = /^(ok(ay)?|yes|yeah|yep|no|nope|none|hi|hello|hey|test(ing)?|what|please|thanks|null|user|student|masters?|bachelors?|bsc|msc|phd|scholarships?)$/i;
/** What to call them in a greeting, or nothing when their name doesn't say. */
export function callName(full: string | null | undefined, country?: string | null): string | null {
  const { given, family, by } = split(full, country);
  const w = (given ?? "").split(" ").filter((x) => x && !TITLE.test(x) && !INITIAL.test(x));
  if (!w.length || ANSWER.test(w[0]!) || /[?@\d]/.test(full ?? "")) return null;
  let n = 1;
  if (by === "family first") {
    // Nguyễn Thị Ánh Tuyết is called Tuyết; Wang Xiao Ming is Xiao Ming, and Kim Min Jun is Min Jun
    if (countryOf(country ?? "")?.iso === "VN" || VIETNAMESE.has(plain(family!))) return cased(w.at(-1)!);
    n = Math.min(2, w.length);
  }
  // Abdul Rahman, Abu Bakar, Zia ur Rehman and Marie Claire: these words don't stand alone
  else if (/^(abdul?|abdel|abdal|abu|umm|ibn|bint|al|el)$/i.test(plain(w[0]!)) || (by === "capitals" && /^(jean|marie|anne)$/i.test(w[0]!))) n = 2;
  if (w[n] && JOINS.test(w[n]!)) n += 2;
  return w.slice(0, n).map((x, i) => (i && JOINS.test(x) ? x.toLowerCase() : cased(x))).join(" ");
}

/** The same for a student: what they asked to be called, else the given name they typed for schools, else their full name's. */
export function calledFrom(portal: unknown, full: string | null | undefined, country?: string | null): string | null {
  const d = (portal ?? {}) as { preferred_name?: string; legal_first_name?: string; passport_country?: string; country_of_birth?: string };
  const said = d.preferred_name?.trim();
  if (said) return cased(said);
  const legal = d.legal_first_name?.trim();
  if (legal) return callName(legal) ?? cased(legal);
  return callName(full, country || d.passport_country || d.country_of_birth);
}
