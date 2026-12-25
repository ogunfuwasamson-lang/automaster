// the Ivyward app in Apple's App Store and on Google Play. APP_STORE_URL and PLAY_STORE_URL are set once each store has
// approved it; until then nobody is sent there. finishing a form on the phone is the default from then on, and Chrome on a
// computer is the second choice (founder's rule, 23 dec 2026). pure
const link = (v: string | undefined, re: RegExp) => (v && re.test(v.trim()) ? v.trim() : null);
export const appStores = () => ({ apple: link(process.env.APP_STORE_URL, /^https:\/\/apps\.apple\.com\/\S+$/), google: link(process.env.PLAY_STORE_URL, /^https:\/\/play\.google\.com\/store\/apps\/details\?\S+$/) });
// is there an app to send someone to at all? which store is theirs is settled on /get-app
export function appStoreUrl(): string | null {
  const s = appStores();
  return s.apple ?? s.google;
}

export type DeviceAsk = { title: string; body: string; note: string; href: string; action: string };

// a school's site only lets the applicant's own device in, and they have neither the app nor Chrome connected: the one
// thing that gets the form through. phoneRefused: this site turns phones away too, so only a computer is left
export function ownDeviceAsk(school: string, o: { id?: string | null; phoneRefused?: boolean } = {}): DeviceAsk {
  const then = o.id ? `?then=${o.id}` : "";
  if (appStoreUrl() && !o.phoneRefused)
    return {
      title: `Finish ${school} on your phone`,
      body: `${school}'s application site only trusts your own device. Get the free Ivyward app, and your agents fill in the form there. You press Submit.`,
      note: "this school's application site only trusts your own device. Get the free Ivyward app and the agents finish it on your phone",
      href: `/get-app${then}`,
      action: "Get the app",
    };
  return {
    title: `Add Ivyward to Chrome to finish ${school}`,
    body: `${school}'s application site ${o.phoneRefused ? "turns phones away too" : "doesn't let cloud browsers in"}, so the agents finish it in your own Chrome. The extension is free on the Chrome Web Store and takes about two minutes on a computer.`,
    note: "this school's application site only lets your own browser in. Add Ivyward to Chrome on a computer (free, about two minutes) and the agents finish it there",
    href: `/connect-chrome${then}`,
    action: "Add to Chrome",
  };
}

// a link to one of these opens the app on an iPhone that has it. the applicant's own pages only: the public site, signing
// in, the operator console and the pages people share stay in the browser
const OPENS = ["/dashboard", "/applications", "/shortlist", "/messages", "/documents", "/profile", "/interview", "/reports", "/credits", "/logins", "/settings", "/move", "/practice"];

// Google's file that says the Android app is ours, from the fingerprints of the certificates it's signed with (Google Play
// Console > App integrity). "get_login_creds": a password saved for the site is offered in the app, and the other way round
export function assetLinks(certs: string | undefined, name: string) {
  const sha256_cert_fingerprints = (certs ?? "").toUpperCase().split(/[\s,]+/).filter((c) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(c));
  if (!sha256_cert_fingerprints.length) return null;
  return [{ relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"], target: { namespace: "android_app", package_name: name, sha256_cert_fingerprints } }];
}

// Apple's own file for that, once the app's team is known. "webcredentials": a password saved for the site is offered in
// the app, and the other way round
export function appLinks(team: string, bundle: string) {
  if (!team) return null;
  const app = `${team}.${bundle}`;
  return {
    applinks: { details: [{ appIDs: [app], components: OPENS.flatMap((p) => [{ "/": p }, { "/": `${p}/*` }]) }] },
    webcredentials: { apps: [app] },
  };
}
