// official pages that are closed for now, and what to say instead of sending someone to one. the DAAD took its sites
// offline after a cyberattack on 17 december 2026: every address on these hosts opens the same notice. applicants are told
// it lasts "until at least 4 January 2027" and that closing dates are extended, on
// https://www.daad-interim.de/en/faq-overview/frequently-asked-questions-personal-funding/ (read on 30 december 2026).
// when its sites are back, take the hosts out; the last day here is a guard for when nobody does
const CLOSED = { hosts: ["daad.de", "study-in-germany.de", "myguide.de"], from: "2026-12-17", until: "2027-01-15" };

export function offline(url: string | null | undefined, today: string): boolean {
  if (!url || today < CLOSED.from || today > CLOSED.until) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return CLOSED.hosts.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export const COURSE_OFFLINE = "This course's page is on the DAAD's website, which has been offline since a cyberattack on 17 December and won't be back before 4 January. For now, look for the course on the university's own website.";
export const AWARD_OFFLINE = "This page is on the DAAD's website, which has been offline since a cyberattack on 17 December. Nobody can apply through it before 4 January at the earliest, and the DAAD says it will extend its closing dates. It posts news at daad-interim.de.";
