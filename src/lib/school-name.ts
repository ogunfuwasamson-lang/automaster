import { UNIVERSITIES } from "@/content/universities";

// what people call a school, for a phone's headings, where "Read and sign University of North Carolina at Chapel Hill"
// takes five lines. initials and nicknames come only from the lists below; any other name keeps its own words, so a
// school is never called something nobody calls it. the full name is still what letters and forms use. pure

const key = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/^the /, "");

const SAID: [string, string][] = [
  // united states
  ["California Institute of Technology", "Caltech"], ["Georgia Institute of Technology", "Georgia Tech"], ["Illinois Institute of Technology", "Illinois Tech"], ["Florida Institute of Technology", "Florida Tech"],
  ["Rochester Institute of Technology", "RIT"], ["New Jersey Institute of Technology", "NJIT"], ["New York Institute of Technology", "NYIT"], ["Stevens Institute of Technology", "Stevens"], ["Worcester Polytechnic Institute", "WPI"],
  ["Rensselaer Polytechnic Institute", "RPI"], ["Virginia Polytechnic Institute and State University", "Virginia Tech"], ["Missouri University of Science and Technology", "Missouri S&T"], ["Louisiana State University and Agricultural and Mechanical College", "LSU"],
  ["Pennsylvania State University", "Penn State"], ["North Carolina State University", "NC State"], ["North Carolina State University at Raleigh", "NC State"], ["University of Pennsylvania", "Penn"], ["University of Southern California", "USC"],
  ["University of California, Los Angeles", "UCLA"], ["University of California, San Francisco", "UCSF"], ["University of Illinois Urbana-Champaign", "UIUC"], ["University of Illinois at Urbana-Champaign", "UIUC"], ["University of Illinois Chicago", "UIC"],
  ["University of Illinois at Chicago", "UIC"], ["University of Maryland, Baltimore County", "UMBC"], ["Washington University in St. Louis", "WashU"], ["University at Buffalo", "Buffalo"], ["City University of New York", "CUNY"], ["Southern Methodist University", "SMU"],
  ["Texas A&M University", "Texas A&M"], ["Boston College", "Boston College"], ["Miami University", "Miami University"], ["Duke Kunshan University", "Duke Kunshan"],
  // united kingdom and ireland
  ["London School of Hygiene and Tropical Medicine", "LSHTM"], ["Queen Mary University of London", "Queen Mary"], ["Queen Mary, University of London", "Queen Mary"], ["University of the Arts London", "UAL"], ["SOAS University of London", "SOAS"],
  ["Goldsmiths, University of London", "Goldsmiths"], ["Royal Holloway, University of London", "Royal Holloway"], ["University of the West of England", "UWE Bristol"], ["Queen's University Belfast", "Queen's Belfast"], ["University of London", "University of London"],
  ["Trinity College Dublin", "Trinity Dublin"], ["University College Dublin", "UCD"], ["University College Cork", "UCC"], ["Dublin City University", "DCU"],
  // canada
  ["Memorial University of Newfoundland", "Memorial"], ["Queen's University", "Queen's"], ["York University", "York University"],
  // europe
  ["Swiss Federal Institute of Technology Zurich", "ETH"], ["École Polytechnique Fédérale de Lausanne", "EPFL"], ["Swiss Federal Institute of Technology Lausanne", "EPFL"], ["KTH Royal Institute of Technology", "KTH"], ["Royal Institute of Technology", "KTH"],
  ["Chalmers University of Technology", "Chalmers"], ["Norwegian University of Science and Technology", "NTNU"], ["Technical University of Denmark", "DTU"], ["Copenhagen Business School", "CBS"], ["Delft University of Technology", "TU Delft"],
  ["Eindhoven University of Technology", "TU Eindhoven"], ["Vrije Universiteit Amsterdam", "VU Amsterdam"], ["Vienna University of Technology", "TU Wien"], ["Karlsruhe Institute of Technology", "KIT"], ["Ludwig Maximilian University of Munich", "LMU Munich"],
  ["Ludwig-Maximilians-Universität München", "LMU Munich"], ["Friedrich-Alexander-Universität Erlangen-Nürnberg", "FAU"], ["Friedrich Alexander University Erlangen-Nuremberg", "FAU"], ["Rheinland-Pfälzische Technische Universität Kaiserslautern-Landau", "RPTU"],
  ["Humboldt University of Berlin", "Humboldt"], ["Humboldt-Universität zu Berlin", "Humboldt"], ["Free University of Berlin", "FU Berlin"], ["Freie Universität Berlin", "FU Berlin"], ["Institut Polytechnique de Paris", "IP Paris"], ["Central European University", "CEU"],
  // africa, asia and australia
  ["Kwame Nkrumah University of Science and Technology", "KNUST"], ["American University of Beirut", "AUB"], ["American University in Cairo", "AUC"], ["University of the Witwatersrand", "Wits"], ["University of Cape Town", "UCT"], ["African Leadership University", "ALU"],
  ["King Abdullah University of Science and Technology", "KAUST"], ["King Fahd University of Petroleum and Minerals", "KFUPM"], ["Hong Kong University of Science and Technology", "HKUST"], ["University of Hong Kong", "HKU"], ["Chinese University of Hong Kong", "CUHK"],
  ["City University of Hong Kong", "CityU"], ["Hong Kong Polytechnic University", "PolyU"], ["National University of Singapore", "NUS"], ["Nanyang Technological University", "NTU"], ["Singapore Management University", "SMU Singapore"],
  ["Korea Advanced Institute of Science and Technology", "KAIST"], ["Pohang University of Science and Technology", "POSTECH"], ["Tokyo Institute of Technology", "Tokyo Tech"], ["Indian Institute of Science", "IISc"], ["University of New South Wales", "UNSW"],
  ["UNSW Sydney", "UNSW"], ["Australian National University", "ANU"], ["University of Technology Sydney", "UTS"], ["Queensland University of Technology", "QUT"], ["RMIT University", "RMIT"],
];
const said = new Map([...UNIVERSITIES.map((u) => [u.name, u.short] as [string, string]), ...SAID].map(([name, short]) => [key(name), short]));

// a system's campuses are told apart by the campus, not by the words they share
const CAMPUS: [RegExp, string][] = [
  [/^(?:the )?university of california(?:,|\s*-|\s+at|\s)\s*(.+)$/i, "UC"], [/^california state university(?:,|\s*-|\s+at|\s)\s*(.+)$/i, "Cal State"], [/^(?:the )?university of texas(?:,|\s*-|\s+at|\s)\s*(.+)$/i, "UT"],
  [/^(?:the )?university of north carolina(?:,|\s*-|\s+at|\s)\s*(.+)$/i, "UNC"], [/^(?:the )?university of massachusetts(?:,|\s*-|\s+at|\s)\s*(.+)$/i, "UMass"], [/^(?:the )?state university of new york(?:,|\s*-|\s+at|\s)\s*(.+)$/i, "SUNY"],
  [/^indian institute of technology(?:,|\s*-|\s)\s*(.+)$/i, "IIT"], [/^indian institute of management(?:,|\s*-|\s)\s*(.+)$/i, "IIM"], [/^(?:technical university of|technische universität|technische universiteit)\s+(.+)$/i, "TU"],
];
// "University of Toronto" is Toronto; "University of Technology" and "University of the Arts" aren't Technology and Arts
const SUBJECT = /^(?:the )?(?:technology|science|sciences|applied|arts|economics|business|medicine|health|medical|education|engineering|management|law|life|agricultur\w*|electronic|international|social|fine|music|design|sport|theology|petroleum)\b/i;
// what a name can't be cut down to
const BARE = /^(?:the|state|national|open|new|city|technical|american|international|central|federal|royal|european|northern|southern|eastern|western|free|christian|catholic|islamic|women's)$/i;
const ABROAD = /^(?:Université|Universität|Universiteit|Universidad|Universidade|Università|Universitat|Universitetet i|Uniwersytet|Univerzita)\s+(?:degli [Ss]tudi di |de la |de l'|de |du |des |di |della |do |da |zu |van )?(\p{Lu}[\p{L}\p{M}' -]*)$/u;
const KIND = /^(?:aut|nac|nat|pol|cat|téc|tec|fed|est|lib|pont|comp|per|lum|gust)/i; // Autónoma, Nacional, Politécnica…: a kind of university, not its name

/** "Kingsbridge University, School of Business" is Kingsbridge. */
export function shortName(name: string): string {
  const full = name.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const parts = full.split(",").map((x) => x.trim()), base = parts[0];
  for (let n = parts.length; n > 1; n--) { const s = said.get(key(parts.slice(0, n).join(" "))); if (s) return s; }
  for (const [r, s] of CAMPUS) { const c = full.match(r)?.[1].split(",")[0].trim(); if (c && !SUBJECT.test(c)) return said.get(key(base)) ?? `${s} ${c}`; }
  const known = said.get(key(base));
  if (known) return known;
  const of = base.match(/^(?:the )?university of (.+)$/i)?.[1];
  if (of) return SUBJECT.test(of) ? base.replace(/^the /i, "") : of.replace(/^the /i, "").replace(/ at /i, " ");
  const there = base.match(ABROAD)?.[1];
  if (there && !KIND.test(there)) return there.trim();
  const cut = base.replace(/^the\s+/i, "").replace(/\s+(University|College|Institute)$/i, "").trim();
  return cut.length >= 3 && !BARE.test(cut) && !/^national /i.test(cut) ? cut : base;
}

/** What to call each of these schools so that no two of them sound the same: two that shorten to one word keep more of their names. */
export function shortNames(names: string[]): Map<string, string> {
  const by = (f: (n: string) => string, among: string[]) => { const seen = new Map<string, Set<string>>(); for (const n of among) seen.set(f(n), (seen.get(f(n)) ?? new Set()).add(n)); return seen; };
  const all = [...new Set(names)], first = (n: string) => n.split(",")[0].trim();
  const short = by(shortName, all), plain = by(first, all);
  return new Map(all.map((n) => [n, short.get(shortName(n))!.size === 1 ? shortName(n) : plain.get(first(n))!.size === 1 ? first(n) : n.trim()]));
}

/** What the questions for an essay are asked under: "Your Toronto essay". The name as it's cleaned (lib/match-rules cleanSchool). */
export const essayFor = (school: string | null | undefined) => `Your ${school ? `${shortName(school)} ` : ""}essay`;
