// every country's calling code, for phone boxes with a country picker beside them. pure
const ROWS =
  "AF 93 Afghanistan|AL 355 Albania|DZ 213 Algeria|AS 1684 American Samoa|AD 376 Andorra|AO 244 Angola|AI 1264 Anguilla|AG 1268 Antigua and Barbuda|AR 54 Argentina|AM 374 Armenia|AW 297 Aruba|AU 61 Australia|AT 43 Austria|AZ 994 Azerbaijan|" +
  "BS 1242 Bahamas|BH 973 Bahrain|BD 880 Bangladesh|BB 1246 Barbados|BY 375 Belarus|BE 32 Belgium|BZ 501 Belize|BJ 229 Benin|BM 1441 Bermuda|BT 975 Bhutan|BO 591 Bolivia|BA 387 Bosnia and Herzegovina|BW 267 Botswana|BR 55 Brazil|VG 1284 British Virgin Islands|BN 673 Brunei|BG 359 Bulgaria|BF 226 Burkina Faso|BI 257 Burundi|" +
  "KH 855 Cambodia|CM 237 Cameroon|CA 1 Canada|CV 238 Cape Verde|KY 1345 Cayman Islands|CF 236 Central African Republic|TD 235 Chad|CL 56 Chile|CN 86 China|CO 57 Colombia|KM 269 Comoros|CG 242 Congo|CD 243 Democratic Republic of the Congo|CK 682 Cook Islands|CR 506 Costa Rica|CI 225 Côte d'Ivoire|HR 385 Croatia|CU 53 Cuba|CW 599 Curaçao|CY 357 Cyprus|CZ 420 Czechia|" +
  "DK 45 Denmark|DJ 253 Djibouti|DM 1767 Dominica|DO 1809 Dominican Republic|EC 593 Ecuador|EG 20 Egypt|SV 503 El Salvador|GQ 240 Equatorial Guinea|ER 291 Eritrea|EE 372 Estonia|SZ 268 Eswatini|ET 251 Ethiopia|FK 500 Falkland Islands|FO 298 Faroe Islands|FJ 679 Fiji|FI 358 Finland|FR 33 France|GF 594 French Guiana|PF 689 French Polynesia|" +
  "GA 241 Gabon|GM 220 Gambia|GE 995 Georgia|DE 49 Germany|GH 233 Ghana|GI 350 Gibraltar|GR 30 Greece|GL 299 Greenland|GD 1473 Grenada|GP 590 Guadeloupe|GU 1671 Guam|GT 502 Guatemala|GN 224 Guinea|GW 245 Guinea-Bissau|GY 592 Guyana|HT 509 Haiti|HN 504 Honduras|HK 852 Hong Kong|HU 36 Hungary|" +
  "IS 354 Iceland|IN 91 India|ID 62 Indonesia|IR 98 Iran|IQ 964 Iraq|IE 353 Ireland|IL 972 Israel|IT 39 Italy|JM 1876 Jamaica|JP 81 Japan|JO 962 Jordan|KZ 77 Kazakhstan|KE 254 Kenya|KI 686 Kiribati|XK 383 Kosovo|KW 965 Kuwait|KG 996 Kyrgyzstan|LA 856 Laos|LV 371 Latvia|LB 961 Lebanon|LS 266 Lesotho|LR 231 Liberia|LY 218 Libya|LI 423 Liechtenstein|LT 370 Lithuania|LU 352 Luxembourg|" +
  "MO 853 Macau|MG 261 Madagascar|MW 265 Malawi|MY 60 Malaysia|MV 960 Maldives|ML 223 Mali|MT 356 Malta|MH 692 Marshall Islands|MQ 596 Martinique|MR 222 Mauritania|MU 230 Mauritius|MX 52 Mexico|FM 691 Micronesia|MD 373 Moldova|MC 377 Monaco|MN 976 Mongolia|ME 382 Montenegro|MS 1664 Montserrat|MA 212 Morocco|MZ 258 Mozambique|MM 95 Myanmar|" +
  "NA 264 Namibia|NR 674 Nauru|NP 977 Nepal|NL 31 Netherlands|NC 687 New Caledonia|NZ 64 New Zealand|NI 505 Nicaragua|NE 227 Niger|NG 234 Nigeria|KP 850 North Korea|MK 389 North Macedonia|NO 47 Norway|OM 968 Oman|PK 92 Pakistan|PW 680 Palau|PS 970 Palestine|PA 507 Panama|PG 675 Papua New Guinea|PY 595 Paraguay|PE 51 Peru|PH 63 Philippines|PL 48 Poland|PT 351 Portugal|PR 1787 Puerto Rico|QA 974 Qatar|" +
  "RE 262 Réunion|RO 40 Romania|RU 7 Russia|RW 250 Rwanda|KN 1869 Saint Kitts and Nevis|LC 1758 Saint Lucia|VC 1784 Saint Vincent and the Grenadines|WS 685 Samoa|SM 378 San Marino|ST 239 São Tomé and Príncipe|SA 966 Saudi Arabia|SN 221 Senegal|RS 381 Serbia|SC 248 Seychelles|SL 232 Sierra Leone|SG 65 Singapore|SK 421 Slovakia|SI 386 Slovenia|SB 677 Solomon Islands|SO 252 Somalia|ZA 27 South Africa|KR 82 South Korea|SS 211 South Sudan|ES 34 Spain|LK 94 Sri Lanka|SD 249 Sudan|SR 597 Suriname|SE 46 Sweden|CH 41 Switzerland|SY 963 Syria|" +
  "TW 886 Taiwan|TJ 992 Tajikistan|TZ 255 Tanzania|TH 66 Thailand|TL 670 Timor-Leste|TG 228 Togo|TO 676 Tonga|TT 1868 Trinidad and Tobago|TN 216 Tunisia|TR 90 Turkey|TM 993 Turkmenistan|TC 1649 Turks and Caicos Islands|TV 688 Tuvalu|UG 256 Uganda|UA 380 Ukraine|AE 971 United Arab Emirates|GB 44 United Kingdom|US 1 United States|UY 598 Uruguay|UZ 998 Uzbekistan|VU 678 Vanuatu|VA 379 Vatican City|VE 58 Venezuela|VN 84 Vietnam|VI 1340 U.S. Virgin Islands|YE 967 Yemen|ZM 260 Zambia|ZW 263 Zimbabwe";

export type Dial = { iso: string; code: string; name: string };
const DIALS: Dial[] = ROWS.split("|").map((r) => {
  const [, iso, code, name] = r.match(/^(\w\w) (\d+) (.+)$/)!;
  return { iso, code, name };
});
// canada shares +1 with the united states: told apart by the area code
const CANADA = new Set("204 226 236 249 250 257 263 289 306 343 354 365 367 368 382 403 416 418 428 431 437 438 450 468 474 506 514 519 548 579 581 584 587 604 613 639 647 672 683 705 709 742 753 778 780 782 807 819 825 867 873 879 902 905 942".split(" "));
const longest = [...DIALS].sort((a, b) => b.code.length - a.code.length);

export type Phone = Dial & { calling: string; national: string; full: string };
// "+234 803 123 4567" -> nigeria, +234, 8031234567. null for a number without its country's code: it isn't guessed
export function splitPhone(value: string): Phone | null {
  const t = value.trim().replace(/^00(?=[1-9])/, "+");
  if (!t.startsWith("+")) return null;
  const digits = t.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 16) return null;
  let d = longest.find((x) => digits.startsWith(x.code));
  if (!d) return null;
  if (d.code === "1") d = DIALS.find((x) => x.iso === (CANADA.has(digits.slice(1, 4)) ? "CA" : "US"))!;
  // jamaica is +1 876…: its calling code is 1, and the 876 belongs to the number
  const calling = d.code.startsWith("1") ? "1" : d.iso === "KZ" ? "7" : d.code;
  const rest = digits.slice(calling.length);
  // the 0 people dial at home ("+44 (0)20…") isn't part of it abroad, except in italy
  const national = d.iso === "IT" ? rest : rest.replace(/^0/, "");
  return { ...d, calling, national, full: `+${calling}${national}` };
}
