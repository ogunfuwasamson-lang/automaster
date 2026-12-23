// whose site is this? Before a student's details, documents or password go into a page, the question is never what the
// address looks like ("/register/", "apply") but who can put a page there. Pure, so it's tested.

// services where anyone can open a site: every customer has an address of their own under them, so two of these
// addresses are two different owners, and "it's on Salesforce" says nothing about whose it is
const OPEN_HOSTING = [
  "my.site.com", "force.com", "my.salesforce.com", "my.salesforce-sites.com", "secure.force.com", "powerappsportals.com", "microsoftcrmportals.com", "dynamics.com",
  "azurewebsites.net", "cloudapp.net", "azurefd.net", "web.core.windows.net", "b2clogin.com", "ciamlogin.com", "onmicrosoft.com", "sharepoint.com",
  "herokuapp.com", "herokudns.com", "github.io", "gitlab.io", "netlify.app", "vercel.app", "pages.dev", "workers.dev", "web.app", "firebaseapp.com", "appspot.com", "run.app", "cloudfunctions.net",
  "amazonaws.com", "cloudfront.net", "awsapps.com", "amplifyapp.com", "onrender.com", "fly.dev", "railway.app", "surge.sh", "glitch.me", "replit.app", "repl.co", "ngrok.io", "ngrok-free.app", "trycloudflare.com",
  "wordpress.com", "blogspot.com", "wixsite.com", "wixstudio.com", "weebly.com", "webflow.io", "squarespace.com", "myshopify.com", "godaddysites.com", "carrd.co", "notion.site", "framer.website", "framer.app", "strikingly.com", "jimdosite.com", "ucraft.net", "bubbleapps.io", "softr.app", "typeform.com", "jotform.com", "formstack.com", "zoho.com", "zohopublic.com", "youcanbook.me", "zoom.us", "hubspotpagebuilder.com", "hs-sites.com", "unbounce.com",
];
const OPEN = new RegExp(`(?:^|\\.)([^.]+\\.(?:${OPEN_HOSTING.map((h) => h.replace(/[.]/g, "\\.")).join("|")}))$`, "i");
const OPEN_BASE = new RegExp(`(?:^|\\.)(?:${OPEN_HOSTING.map((h) => h.replace(/[.]/g, "\\.")).join("|")})$`, "i");

// application systems a school has to be a customer of: nobody else can put a form there
const PLATFORMS = /(^|\.)(liaisoncas\.com|liaisonedu\.com|myliaison\.com|technolutions\.net|technolutions\.com|collegenet\.com|applyweb\.com|applyyourself\.com|embark\.com|elluciancrmrecruit\.com|studylink\.com|kiratalent\.com|studielink\.nl|uni-assist\.de|ucas\.com|commonapp\.org|dreamapply\.com|ouac\.on\.ca|educationplannerbc\.ca|applyalberta\.ca|universityadmissions\.se|antagning\.se|parcoursup\.fr|monmaster\.gouv\.fr|campusfrance\.org|mobility-online\.de|tribalsits\.com|omnivox\.ca)$/i;

export function hostRoot(host: string): string {
  // apply.babson.edu -> babson.edu ; gradapply.ox.ac.uk -> ox.ac.uk
  const parts = host.toLowerCase().split(".").filter(Boolean);
  const cc = parts.length >= 3 && /^(ac|co|edu|gov|org|com)$/.test(parts[parts.length - 2]) && parts[parts.length - 1].length === 2;
  return parts.slice(cc ? -3 : -2).join(".");
}

const clean = (host: string) => host.toLowerCase().replace(/\.$/, "").replace(/:\d+$/, "");

export function hostOfUrl(url: string | null | undefined): string {
  try {
    const u = new URL(url ?? "");
    return u.protocol === "https:" || u.protocol === "http:" ? clean(u.hostname) : "";
  } catch {
    return "";
  }
}

export const openHosting = (host: string) => OPEN_BASE.test(clean(host));
export const applicationPlatform = (host: string) => PLATFORMS.test(clean(host));

// the owner's whole site: apply.ox.ac.uk -> ox.ac.uk, but babsongrad.my.site.com stays itself
export function siteOf(host: string): string {
  const h = clean(host);
  return h.match(OPEN)?.[1] ?? hostRoot(h);
}

export const sameSite = (a: string, b: string) => !!a && !!b && siteOf(a) === siteOf(b);

// two addresses for the same school's form? on an application system every school has an address of its own
export function samePlace(a: string, b: string): boolean {
  const [x, y] = [hostOfUrl(a), hostOfUrl(b)];
  return !!x && !!y && (applicationPlatform(x) || applicationPlatform(y) ? x === y : sameSite(x, y));
}

// is this address on one of these sites (addresses or hosts of the school: its website, its application form)?
export function onOneOf(url: string, sites: (string | null | undefined)[]): boolean {
  const host = hostOfUrl(url);
  return !!host && sites.some((s) => !!s && sameSite(host, s.includes("/") ? hostOfUrl(s) : s));
}

// may the agents fill a form here for a student of this school? on the school's own site, or an application system
// only schools can use. Everything else is the student's to open
export const mayFillAt = (url: string, schoolSites: (string | null | undefined)[]) => onOneOf(url, schoolSites) || applicationPlatform(hostOfUrl(url));

// links in newsletters go through the sender's click counter first. Following those (and only those) shows where a link
// really leads, without opening the page itself before the student has said yes
const COUNTER = /^(mx\.technolutions\.net|[\w-]+\.ct\.sendgrid\.net|[\w.-]*\.list-manage\.com|[\w-]+\.hubspotlinks\.com|[\w.-]*\.exacttarget\.com|[\w-]+\.pardot\.com|(click|clicks|links?|lnk|trk|track|tracking|elink|elinks|e|email|em|go|url\d*|t)\.[\w.-]+)$/i;
export const clickCounter = (url: string) => COUNTER.test(hostOfUrl(url));
