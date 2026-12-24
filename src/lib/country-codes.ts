// every country by every name a form gives it: "Nigeria (NG)", "Korea, Republic of", "Ivory Coast", "British", "Kenia".
// two names are the same answer only when they are the same country, so a list that has Niger and not Nigeria is a list
// without the answer on it. a row: its two codes, its name, then other names and the word for its people. languages too. pure
const ROWS =
  "AF AFG Afghanistan;Afghan|AX ALA Åland Islands;Aland|AL ALB Albania;Albanian|DZ DZA Algeria;Algerian;People's Democratic Republic of Algeria|AS ASM American Samoa;Samoa American;American Samoan|AD AND Andorra;Andorran|AO AGO Angola;Angolan|AI AIA Anguilla;Anguillan|AQ ATA Antarctica|AG ATG Antigua and Barbuda;Antigua;Antiguan|AR ARG Argentina;Argentine;Argentinian;Argentinean|AM ARM Armenia;Armenian|AW ABW Aruba;Aruban|AU AUS Australia;Australian|AT AUT Austria;Austrian|AZ AZE Azerbaijan;Azerbaijani;Azeri|" +
  "BS BHS Bahamas;Bahamian|BH BHR Bahrain;Bahraini|BD BGD Bangladesh;Bangladeshi;People's Republic of Bangladesh|BB BRB Barbados;Barbadian;Bajan|BY BLR Belarus;Belarusian;Belarussian;Byelorussia|BE BEL Belgium;Belgian|BZ BLZ Belize;Belizean|BJ BEN Benin;Beninese;Beninois|BM BMU Bermuda;Bermudian;Bermudan|BT BTN Bhutan;Bhutanese|BO BOL Bolivia;Bolivian;Bolivia Plurinational State;Plurinational State of Bolivia|BQ BES Bonaire, Sint Eustatius and Saba;Bonaire;Caribbean Netherlands|BA BIH Bosnia and Herzegovina;Bosnia;Bosnian|BW BWA Botswana;Motswana;Batswana;Botswanan|BV BVT Bouvet Island|BR BRA Brazil;Brazilian;Brasil|IO IOT British Indian Ocean Territory|BN BRN Brunei;Brunei Darussalam;Bruneian|BG BGR Bulgaria;Bulgarian|BF BFA Burkina Faso;Burkinabe;Burkina|BI BDI Burundi;Burundian|" +
  "CV CPV Cape Verde;Cabo Verde;Cape Verdean;Cabo Verdean|KH KHM Cambodia;Cambodian|CM CMR Cameroon;Cameroonian|CA CAN Canada;Canadian|KY CYM Cayman Islands;Caymanian|CF CAF Central African Republic;Central African|TD TCD Chad;Chadian|CL CHL Chile;Chilean|CN CHN China;Chinese;People's Republic of China;PRC;PR China;Mainland China;China Mainland;China People's Republic|CX CXR Christmas Island|CC CCK Cocos (Keeling) Islands;Cocos Islands;Keeling Islands|CO COL Colombia;Colombian|KM COM Comoros;Comoran;Comorian|CG COG Congo;Republic of the Congo;Congo Republic;Congo Brazzaville;Congo Republic Brazzaville|CD COD Democratic Republic of the Congo;Congo Democratic Republic;Congo Democratic;DR Congo;DRC;Congo DR;Congo DRC;Congo Kinshasa;Congo Democratic Republic Kinshasa;Zaire|CK COK Cook Islands;Cook Islander|CR CRI Costa Rica;Costa Rican|CI CIV Côte d'Ivoire;Ivory Coast;Ivorian;Cote d'Ivoire Ivory Coast;Ivory Coast Cote d'Ivoire|HR HRV Croatia;Croatian;Croat|CU CUB Cuba;Cuban|CW CUW Curaçao;Curacaoan|CY CYP Cyprus;Cypriot|CZ CZE Czechia;Czech Republic;Czech|" +
  "DK DNK Denmark;Danish;Dane|DJ DJI Djibouti;Djiboutian|DM DMA Dominica;Commonwealth of Dominica|DO DOM Dominican Republic|EC ECU Ecuador;Ecuadorian;Ecuadorean|EG EGY Egypt;Egyptian;Arab Republic of Egypt;Egypt Arab Republic|SV SLV El Salvador;Salvadoran;Salvadorean;Salvadorian|GQ GNQ Equatorial Guinea;Guinea Equatorial;Equatorial Guinean;Equatoguinean|ER ERI Eritrea;Eritrean|EE EST Estonia;Estonian|SZ SWZ Eswatini;Swaziland;Swazi;Eswatini Swaziland;Swaziland Eswatini|ET ETH Ethiopia;Ethiopian;Federal Democratic Republic of Ethiopia|FK FLK Falkland Islands;Falkland Islands Malvinas;Falklands;Malvinas|FO FRO Faroe Islands;Faeroe Islands;Faroese|FJ FJI Fiji;Fijian|FI FIN Finland;Finnish;Finn|FR FRA France;French;Metropolitan France;France Metropolitan|GF GUF French Guiana;Guiana French|PF PYF French Polynesia;Polynesia French|TF ATF French Southern Territories;French Southern and Antarctic Lands|" +
  "GA GAB Gabon;Gabonese|GM GMB Gambia;Gambian|GE GEO Georgia;Georgian|DE DEU Germany;German;Deutschland|GH GHA Ghana;Ghanaian;Ghanian|GI GIB Gibraltar;Gibraltarian|GR GRC Greece;Greek;Hellas;Hellenic Republic|GL GRL Greenland;Greenlandic;Greenlander|GD GRD Grenada;Grenadian|GP GLP Guadeloupe;Guadeloupean|GU GUM Guam;Guamanian|GT GTM Guatemala;Guatemalan|GG GGY Guernsey|GN GIN Guinea;Guinean;Guinea Conakry|GW GNB Guinea-Bissau;Bissau Guinean;Guinea Bissauan|GY GUY Guyana;Guyanese|HT HTI Haiti;Haitian|HM HMD Heard Island and McDonald Islands;Heard and McDonald Islands;Heard and Mc Donald Islands|VA VAT Vatican City;Holy See;Vatican;Holy See Vatican City State;Vatican City State;Vatican City Holy See|HN HND Honduras;Honduran|HK HKG Hong Kong;Hong Kong SAR;Hong Kong China;China Hong Kong;Hong Kong SAR China;China Hong Kong SAR;Hong Kong Special Administrative Region;Hong Kong Special Administrative Region of China;Hong Konger|HU HUN Hungary;Hungarian|" +
  "IS ISL Iceland;Icelandic;Icelander|IN IND India;Indian|ID IDN Indonesia;Indonesian|IR IRN Iran;Iranian;Persia|IQ IRQ Iraq;Iraqi|IE IRL Ireland;Irish;Eire;Irish Republic;Southern Ireland;Ireland Southern|IM IMN Isle of Man;Man Isle;Manx|IL ISR Israel;Israeli|IT ITA Italy;Italian|JM JAM Jamaica;Jamaican|JP JPN Japan;Japanese|JE JEY Jersey|JO JOR Jordan;Jordanian|KZ KAZ Kazakhstan;Kazakh;Kazakhstani;Kazakstan|KE KEN Kenya;Kenyan|KI KIR Kiribati;I Kiribati|KP PRK North Korea;Korea North;Democratic People's Republic of Korea;Korea Democratic People's Republic;Korea Democratic People's;DPRK;DPR Korea;Korea DPR;Korea DPRK;North Korean|KR KOR South Korea;Korea South;Korea;Republic of Korea;Korea Republic;Korea Republic South;South Korean;Korean|XK XKX Kosovo;Kosovar;Kosovan|KW KWT Kuwait;Kuwaiti|KG KGZ Kyrgyzstan;Kyrgyz;Kyrgyzstani;Kirghizia|" +
  "LA LAO Laos;Lao;Laotian;Lao PDR;Lao People's Democratic Republic;Laos People's Democratic Republic|LV LVA Latvia;Latvian|LB LBN Lebanon;Lebanese|LS LSO Lesotho;Basotho;Mosotho|LR LBR Liberia;Liberian|LY LBY Libya;Libyan;Libyan Arab Jamahiriya;Libyan Arab|LI LIE Liechtenstein;Liechtensteiner|LT LTU Lithuania;Lithuanian|LU LUX Luxembourg;Luxemburg;Luxembourger|MO MAC Macau;Macao;Macau SAR;Macao SAR;Macau China;Macao China;China Macau;China Macao;Macau SAR China;Macao SAR China;China Macao SAR;Macao Special Administrative Region of China;Macanese|MG MDG Madagascar;Malagasy;Madagascan|MW MWI Malawi;Malawian|MY MYS Malaysia;Malaysian|MV MDV Maldives;Maldivian|ML MLI Mali;Malian|MT MLT Malta;Maltese|MH MHL Marshall Islands;Marshallese|MQ MTQ Martinique;Martinican;Martiniquais|MR MRT Mauritania;Mauritanian|MU MUS Mauritius;Mauritian|YT MYT Mayotte;Mahoran|MX MEX Mexico;Mexican;United Mexican States|FM FSM Micronesia;Micronesian;Federated States of Micronesia;Micronesia Federated States|MD MDA Moldova;Moldovan;Moldavia|MC MCO Monaco;Monegasque;Monacan|MN MNG Mongolia;Mongolian|ME MNE Montenegro;Montenegrin|MS MSR Montserrat;Montserratian|MA MAR Morocco;Moroccan|MZ MOZ Mozambique;Mozambican;Mocambique|MM MMR Myanmar;Burma;Burmese;Myanmar Burma;Burma Myanmar|" +
  "NA NAM Namibia;Namibian|NR NRU Nauru;Nauruan|NP NPL Nepal;Nepalese;Nepali;Federal Democratic Republic of Nepal|NL NLD Netherlands;Dutch;Holland;Netherlands Holland;Holland Netherlands|NC NCL New Caledonia;New Caledonian|NZ NZL New Zealand;New Zealander|NI NIC Nicaragua;Nicaraguan|NE NER Niger;Nigerien|NG NGA Nigeria;Nigerian|NU NIU Niue;Niuean|NF NFK Norfolk Island|MK MKD North Macedonia;Macedonia;Macedonian;FYROM;Macedonia FYROM;Macedonia FYR;FYR Macedonia;Macedonia Former Yugoslav Republic;Former Yugoslav Republic of Macedonia;Macedonia North|MP MNP Northern Mariana Islands|NO NOR Norway;Norwegian|OM OMN Oman;Omani|PK PAK Pakistan;Pakistani|PW PLW Palau;Palauan|PS PSE Palestine;Palestinian;Palestinian Territory;Palestinian Territories;Palestinian Territory Occupied;Palestinian Territories Occupied;Occupied Palestinian Territory;Occupied Palestinian Territories;West Bank and Gaza|PA PAN Panama;Panamanian|PG PNG Papua New Guinea;New Guinea Papua;Papua New Guinean|PY PRY Paraguay;Paraguayan|PE PER Peru;Peruvian|PH PHL Philippines;Filipino;Filipina;Philippine|PN PCN Pitcairn;Pitcairn Islands|PL POL Poland;Polish;Pole|PT PRT Portugal;Portuguese|PR PRI Puerto Rico;Puerto Rican|QA QAT Qatar;Qatari|" +
  "RE REU Réunion;La Reunion|RO ROU Romania;Romanian;Rumania;Roumania|RU RUS Russia;Russian Federation;Russian|RW RWA Rwanda;Rwandan;Rwandese|BL BLM Saint Barthélemy|SH SHN Saint Helena;Saint Helena, Ascension and Tristan da Cunha|KN KNA Saint Kitts and Nevis;Saint Kitts;Kittitian|LC LCA Saint Lucia;Saint Lucian|MF MAF Saint Martin;Saint Martin French Part;Saint Martin French|PM SPM Saint Pierre and Miquelon|VC VCT Saint Vincent and the Grenadines;Saint Vincent;Vincentian|WS WSM Samoa;Samoan;Western Samoa;Samoa Western|SM SMR San Marino;Sammarinese|ST STP São Tomé and Príncipe;Sao Tome;Sao Tomean;Democratic Republic of Sao Tome and Principe|SA SAU Saudi Arabia;Saudi;Saudi Arabian;KSA|SN SEN Senegal;Senegalese|RS SRB Serbia;Serbian;Serb|SC SYC Seychelles;Seychellois|SL SLE Sierra Leone;Sierra Leonean|SG SGP Singapore;Singaporean|SX SXM Sint Maarten;Saint Maarten;Sint Maarten Dutch Part;Saint Martin Dutch Part;Saint Martin Dutch|SK SVK Slovakia;Slovak;Slovakian|SI SVN Slovenia;Slovenian;Slovene|SB SLB Solomon Islands;Solomon Islander|SO SOM Somalia;Somali;Somalian|ZA ZAF South Africa;South African;Africa South;RSA|GS SGS South Georgia and the South Sandwich Islands;South Georgia|SS SSD South Sudan;Sudan South;South Sudanese|ES ESP Spain;Spanish;Spaniard;Espana|LK LKA Sri Lanka;Sri Lankan;Ceylon;Democratic Socialist Republic of Sri Lanka|SD SDN Sudan;Sudanese|SR SUR Suriname;Surinam;Surinamese|SJ SJM Svalbard and Jan Mayen;Svalbard and Jan Mayen Islands|SE SWE Sweden;Swedish;Swede|CH CHE Switzerland;Swiss;Swiss Confederation|SY SYR Syria;Syrian;Syrian Arab Republic|" +
  "TW TWN Taiwan;Taiwanese;Taiwan Province of China;Taiwan China;China Taiwan;Taiwan ROC;Chinese Taipei;Republic of China|TJ TJK Tajikistan;Tajik;Tajikistani;Tadjikistan|TZ TZA Tanzania;Tanzanian;United Republic of Tanzania;Tanzania United Republic|TH THA Thailand;Thai|TL TLS Timor-Leste;East Timor;Timor East;Timorese;East Timorese;Democratic Republic of Timor-Leste|TG TGO Togo;Togolese|TK TKL Tokelau;Tokelauan|TO TON Tonga;Tongan|TT TTO Trinidad and Tobago;Trinidad;Trinidadian;Trinidadian and Tobagonian|TN TUN Tunisia;Tunisian|TR TUR Turkey;Türkiye;Turkish;Turk;Turkey Turkiye;Turkiye Turkey|TM TKM Turkmenistan;Turkmen|TC TCA Turks and Caicos Islands;Turks and Caicos|TV TUV Tuvalu;Tuvaluan|UG UGA Uganda;Ugandan|UA UKR Ukraine;Ukrainian|AE ARE United Arab Emirates;UAE;United Arab Emirates UAE;UAE United Arab Emirates;Emirati;Emirates|GB GBR United Kingdom;UK;Great Britain;Britain;British;Briton;GB;United Kingdom UK;UK United Kingdom;United Kingdom Great Britain;Great Britain United Kingdom;Great Britain UK;United Kingdom of Great Britain and Northern Ireland;Great Britain and Northern Ireland|US USA United States;United States of America;USA;US;America;American;United States USA;United States US;USA United States;US United States;United States of America USA;USA United States of America|UM UMI United States Minor Outlying Islands;US Minor Outlying Islands;US Outlying Islands;Minor Outlying Islands|UY URY Uruguay;Uruguayan;Eastern Republic of Uruguay|UZ UZB Uzbekistan;Uzbek;Uzbekistani|" +
  "VU VUT Vanuatu;Vanuatuan;Ni Vanuatu|VE VEN Venezuela;Venezuelan;Bolivarian Republic of Venezuela;Venezuela Bolivarian Republic|VN VNM Vietnam;Viet Nam;Vietnamese|VG VGB British Virgin Islands;Virgin Islands British;Virgin Islands UK;BVI|VI VIR U.S. Virgin Islands;Virgin Islands US;United States Virgin Islands;Virgin Islands United States;Virgin Islands of the United States;Virgin Islands American;USVI|WF WLF Wallis and Futuna;Wallis and Futuna Islands|EH ESH Western Sahara;Sahara Western;Sahrawi|YE YEM Yemen;Yemeni;Yemenite|ZM ZMB Zambia;Zambian|ZW ZWE Zimbabwe;Zimbabwean";

// one spelling for a country's name: "St. Kitts & Nevis" and "Saint Kitts and Nevis", "U.S.A." and "USA"
const SHORT: Record<string, string> = { st: "saint", rep: "republic", dem: "democratic", fed: "federated", is: "islands", isl: "islands", island: "islands", n: "north", s: "south" };
const LITTLE = new Set(["the", "and", "of"]);
const fold = (t: string) => t.normalize("NFKD").replace(/[\u0300-\u036f'’‘`´]/g, "");
function words(t: string): string[] {
  const out: string[] = [];
  let letters = "";
  for (const w of [...fold(t).toLowerCase().replace(/&/g, " and ").split(/[^a-z0-9]+/), ""]) {
    if (w.length === 1 && /[a-z]/.test(w)) {
      letters += w;
      continue;
    }
    if (letters) out.push(letters.length > 1 ? letters : (SHORT[letters] ?? letters));
    letters = "";
    if (w && !LITTLE.has(w)) out.push(SHORT[w] ?? w);
  }
  return out;
}

type Row = { iso: string; iso3: string; name: string };
const NAMES = new Map<string, Row>();
const ROW = new Map<string, Row>();
for (const r of ROWS.split("|")) {
  const [, iso, iso3, all] = r.match(/^(\w\w) (\w{3}) (.+)$/)!;
  const names = all.split(";");
  const row = { iso, iso3, name: names[0] };
  ROW.set(iso, row);
  for (const n of names) if (!NAMES.has(words(n).join(" "))) NAMES.set(words(n).join(" "), row);
}
// parts of the united kingdom that some lists have in its place, or beside it
const PARTS: Record<string, string> = { england: "england", scotland: "scotland", scottish: "scotland", wales: "wales", "northern ireland": "northern ireland", "ireland northern": "northern ireland", "northern irish": "northern ireland" };
// words that make it somewhere else: "Netherlands Antilles", "New Guinea", "Outside Nigeria"
const ELSEWHERE = /\b(north|south|east|west|northern|southern|eastern|western|new|minor|outlying|antilles|overseas|territor(y|ies)|other|others|outside|except|excluding|not|non|former|formerly|part|or|democratic|american|british|french|dutch|spanish|portuguese|islands)\b/;
// the official words round a name: "Federal Republic of Nigeria", "Kingdom of Saudi Arabia"
const TITLE = new Set(["republic", "kingdom", "federal", "federative", "islamic", "state", "sultanate", "hashemite", "bolivarian", "plurinational", "socialist", "principality", "commonwealth", "grand", "duchy", "union", "independent", "cooperative", "co", "operative", "oriental"]);

export type Country = { iso: string; part?: string; plain: boolean };
function byName(w: string[]): Omit<Country, "plain"> | null {
  const k = w.join(" ");
  if (!k) return null;
  if (PARTS[k]) return { iso: "GB", part: PARTS[k] };
  const hit = NAMES.get(k) ?? (w.some((x) => TITLE.has(x)) ? NAMES.get(w.filter((x) => !TITLE.has(x)).join(" ")) : undefined);
  return hit ? { iso: hit.iso } : null;
}
// which country these words are, or null. plain: its name and nothing more than a code or a number beside it
export function countryOf(text: string): Country | null {
  const raw = text.trim().slice(0, 160);
  if (!raw) return null;
  const all = words(raw);
  const whole = byName(all);
  if (whole) return { ...whole, plain: true };
  // "Nigeria (+234)", "566 Nigeria"
  const bare = all.filter((w) => !/^\d+$/.test(w));
  const named = bare.length < all.length ? byName(bare) : null;
  if (named) return { ...named, plain: true };
  // "NG - Nigeria", "Nigeria (NGA)", "Nigeria [NGR]"
  for (const [code, rest] of [[bare[0], bare.slice(1)], [bare[bare.length - 1], bare.slice(0, -1)]] as [string | undefined, string[]][]) {
    if (!code || code.length > 3 || !rest.length) continue;
    const c = byName(rest);
    if (c && (new RegExp(`(^|[^A-Za-z])${code.toUpperCase()}([^A-Za-z]|$)`).test(raw) || code === c.iso.toLowerCase() || code === ROW.get(c.iso)?.iso3.toLowerCase())) return { ...c, plain: true };
  }
  // "Nigeria, West Africa", "United Kingdom - England", "Ireland / Éire"
  const bits = raw.split(/[()[\]{}|/;:,•·]|\s[-–—]\s/).map((b) => words(b).filter((w) => !/^\d+$/.test(w))).filter((b) => b.length);
  if (bits.length < 2) return null;
  const known = bits.map((b) => byName(b));
  const found = known.filter((x) => x !== null);
  if (!found.length || bits.some((b, i) => !known[i] && ELSEWHERE.test(b.join(" ")))) return null;
  const isos = new Set(found.map((x) => x.iso));
  if (isos.size === 2 && isos.has("CN")) {
    const own = ["HK", "MO", "TW"].find((x) => isos.has(x));
    return own ? { iso: own, plain: false } : null;
  }
  return isos.size === 1 ? { ...(found.find((x) => x.part) ?? found[0]), plain: found.length === bits.length } : null;
}

// the same in the other languages school forms are written in ("Kenia", "Afrique du Sud"; "Englisch"), from the names every
// phone and browser already carries. made the first time a list needs it
const TONGUES = ["de", "fr", "es", "it", "pt", "nl", "sv", "da", "nb", "fi", "pl", "cs", "sk", "hu", "tr", "ro", "el", "ru", "uk", "zh-Hans", "zh-Hant", "ja", "ko", "ar"];
const letters = (t: string) => t.toLowerCase().replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f'’‘`´]/g, "").replace(/[^\p{L}]+/gu, " ").trim();
// names in use that those lists leave out
const ALSO =
  "CI Elfenbeinküste|GB Großbritannien;Grande-Bretagne;Gran Bretaña;Gran Bretagna;Grã-Bretanha;Groot-Brittannië;Vereinigtes Königreich Großbritannien und Nordirland|US Vereinigte Staaten von Amerika;États-Unis d'Amérique;Estados Unidos de América;Estados Unidos da América;Stati Uniti d'America;Verenigde Staten van Amerika|RU Russische Föderation;Fédération de Russie;Federación de Rusia;Federazione Russa;Federação Russa|CZ Tschechische Republik;République tchèque;República Checa;Repubblica Ceca|SK Slowakische Republik;République slovaque|BY Weißrussland|MD Moldawien;Moldavie|SZ Swasiland|MM Birma;Birmanie|" +
  "CD Demokratische Republik Kongo;Kongo, Demokratische Republik;Kongo (Dem. Republik);République démocratique du Congo;Congo, République démocratique du;Congo (République démocratique);RD Congo;República Democrática del Congo|CG Kongo;Republik Kongo;Kongo, Republik;République du Congo;República del Congo|KR Republik Korea;Korea, Republik;République de Corée;Corée (République de);República de Corea|KP Korea, Demokratische Volksrepublik|CN Volksrepublik China;China, Volksrepublik;République populaire de Chine;República Popular China|TZ Vereinigte Republik Tansania;Tansania, Vereinigte Republik|CV Kap Verde;Cap-Vert|MK Mazedonien;Macédoine|IR Iran, Islamische Republik|VN Viêt Nam";
// the languages people applying speak and study in
const LANGUAGES = "en fr ar pt es de it nl sw am ha ig yo zu xh af so rw rn ln lg wo ff ti om mg sn ny st tn ts ss ve nr ak tw ee ki kam luo tiv ibb efi bm kr hi ur bn pa ta te ml mr gu kn ne si my km lo zh ja ko vi th id ms fil jv fa ps ku tr az uz kk ky tg tk mn ru uk be pl cs sk hu ro bg sr hr bs sl mk sq el he hy ka sv da nb nn fi et lv lt is ga cy ca eu gl mt lb la ht".split(" ");
const told: Partial<Record<"region" | "language", Map<string, string | null>>> = {};
function abroad(kind: "region" | "language"): Map<string, string | null> {
  const had = told[kind];
  if (had) return had;
  const all = (told[kind] = new Map<string, string | null>());
  // one name for two countries, between the languages, is nobody's name
  const add = (name: string, code: string) => {
    const n = letters(name);
    if (n) all.set(n, all.has(n) && all.get(n) !== code ? null : code);
  };
  for (const l of kind === "language" ? ["en", ...TONGUES] : TONGUES)
    try {
      const names = new Intl.DisplayNames([l], { type: kind, fallback: "none" });
      for (const code of kind === "language" ? LANGUAGES : ROW.keys()) add(names.of(code) ?? "", code);
    } catch {
      // an older engine without them: English only
    }
  if (kind === "region")
    for (const r of ALSO.split("|"))
      for (const n of r.slice(3).split(";")) all.set(letters(n), r.slice(0, 2));
  return all;
}
const named = (kind: "region" | "language", text: string): string | null => {
  if (text.length > 80) return null;
  const all = abroad(kind);
  return all.get(letters(text)) ?? all.get(letters(text.replace(/\s*[([].*$/, ""))) ?? null;
};
export const countryAbroad = (text: string) => named("region", text);
export const languageOf = (text: string) => named("language", text);

// for portal boxes that take a code (peoplesoft's 3-letter country prompt)
export function countryCode(name: string, length: 2 | 3): string | null {
  const c = countryOf(name);
  return c?.plain ? (length === 2 ? c.iso : (ROW.get(c.iso)?.iso3 ?? null)) : null;
}
// "NGA" -> "NG"
const CODES = new Map([...ROW.values()].flatMap((r) => [[r.iso, r.iso], [r.iso3, r.iso]] as [string, string][]));
export const countryByCode = (code: string): string | null => CODES.get(code) ?? null;
export const countryName = (iso: string): string | null => ROW.get(iso)?.name ?? null;
// the names to look for it by, the usual one first
const BY = new Map(ROWS.split("|").map((r) => [r.slice(0, 2), r.slice(7).split(";")]));
export const countryNames = (iso: string): string[] => BY.get(iso) ?? [];
