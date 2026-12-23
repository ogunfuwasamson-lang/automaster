// web setup's screens by number (app/onboarding): the wizard and the page that opens it on a step use these.
// every step can be skipped, WhatsApp included (founder, 23 dec 2026; it was required from 26 nov). whoever skips it is
// emailed instead, and can link it later in Settings
export const SETUP = { matches: 3, whatsapp: 4, connect: 5 } as const;

// where WhatsApp is blocked, the step says so. by the country they're connecting from. checked 26 nov 2026: China since
// 2017, North Korea, Turkmenistan (Reuters, RFE/RL), Russia since 12 feb 2026 (Kremlin-confirmed block). Iran lifted its
// ban in december 2024; the UAE, Qatar, Egypt and Jordan restrict calls only, so messages work there.
export const WHATSAPP_BLOCKED: Record<string, string> = { CN: "China", KP: "North Korea", RU: "Russia", TM: "Turkmenistan" };
export const blockedIn = (country: string | null | undefined): string | null => (country ? (WHATSAPP_BLOCKED[country.toUpperCase()] ?? null) : null);

// the country they're connecting from: the host's header (set on Agent37), else Cloudflare's
export const countryFrom = (h: { get(name: string): string | null }) => (h.get("x-vercel-ip-country") ?? h.get("cf-ipcountry") ?? "").toUpperCase() || null;
