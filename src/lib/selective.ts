// schools known everywhere for how few people they take. "few": under about one in five who apply, whatever their grades.
// "strong": meeting the rules isn't enough there, and most people who get in have very good grades. any other school:
// nothing said here, and the grades decide. (australia's and new zealand's big universities take most who meet the rules.)
// it only ever makes a programme look harder (lib/chance), and no number is shown from it. by level, because a college that
// takes one bachelor's applicant in ten often takes one master's applicant in three. pure
import type { StudyLevel } from "@/lib/profile";

export type Selective = "few" | "strong" | null;

// few at every level
const FEW = /\b(harvard|stanford|massachusetts institute of technology|mit sloan|princeton|yale|california institute of technology|caltech|oxford|cambridge|imperial college|london school of economics|lse|london business school|insead|eth z[uü]rich|epfl|[eé]cole polytechnique|national university of singapore|nus|nanyang|tsinghua|peking university|university of hong kong|hkust|hong kong university of science|university of tokyo|kaust|king abdullah university of science|hec paris|wharton|minerva|new york university abu dhabi|nyu abu dhabi|knight-hennessy|gates cambridge)\b/i;
// "Oxford Brookes" and "Anglia Ruskin, Cambridge" aren't Oxford and Cambridge
const NOT_THEM = /\b(brookes|anglia ruskin|harvard extension|cambridge college|cambridge education|oxford international|oxford business college)\b/i;
// few for a bachelor's or a PhD, strong for a master's
const FEW_BUT_MASTERS = /\b(columbia university|barnard|university of pennsylvania|brown university|dartmouth|cornell|duke|northwestern university|johns hopkins|university of chicago|vanderbilt|rice university|washington university in st|notre dame|georgetown|university of california,? (berkeley|los angeles)|uc berkeley|ucla|haas school|anderson school|carnegie mellon|university of southern california|new york university|nyu (?!abu)|university of michigan|ross school of business|university of virginia|university of north carolina|unc chapel hill|georgia institute of technology|georgia tech|emory|tufts|boston university|boston college|northeastern university|university of st andrews|ashesi)\b/i;
// small american colleges: bachelor's only, and very few places with full funding for people from abroad
const COLLEGES = /\b(amherst college|williams college|swarthmore|pomona|bowdoin|wellesley|carleton college|middlebury|wesleyan university|claremont mckenna|harvey mudd|washington and lee|colby college|hamilton college|haverford|vassar|davidson college|grinnell|colgate|bates college|smith college|bryn mawr|oberlin|macalester|barnard|university of richmond|college of the holy cross)\b/i;
const STRONG = /\b(university college london|ucl|university of edinburgh|king['’]s college london|university of manchester|university of warwick|university of bristol|durham university|university of toronto|mcgill|university of british columbia|ubc|sauder|rotman|university of waterloo|mcmaster|queen['’]s university|western university|ivey|schulich|hec montr[eé]al|delft|tu delft|technical university of munich|tum\b|ludwig-maximilians|lmu munich|heidelberg|rwth|mannheim|frankfurt school|ku leuven|kth|aalto|chalmers|copenhagen business school|stockholm school of economics|technical university of denmark|erasmus|rotterdam school|tinbergen|bocconi|politecnico di milano|essec|escp|edhec|sciences po|paris school of economics|paris-saclay|st\.? ?gallen|ie university|ie business school|esade|iese|barcelona school of economics|kaist|seoul national|kyoto university|chinese university of hong kong|singapore management|university of cape town|american university in cairo|technion|university of illinois urbana|university of texas at austin|mccombs|university of wisconsin|university of washington|purdue|university of maryland|university of california|university of rochester|simon business school|kelley school|nova school of business)\b/i;

export function selective(school: string, level: StudyLevel): Selective {
  if (NOT_THEM.test(school)) return null;
  if (FEW.test(school)) return "few";
  if (level === "undergraduate" && COLLEGES.test(school)) return "few";
  if (FEW_BUT_MASTERS.test(school)) return level === "masters" ? "strong" : "few";
  return STRONG.test(school) ? "strong" : null;
}
