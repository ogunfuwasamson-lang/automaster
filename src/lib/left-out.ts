import { hostOfUrl } from "@/lib/site-trust";

// universities that asked us to keep our agents off their site. LEFT_OUT_SITES holds their addresses, with commas or
// spaces between them: "example.edu, applyweb.com/example". from then on no agent fills anything in there: not in our
// browser, not on a phone, not in Chrome. the applicant is told, and sends it themselves. an address covers everything
// under it; with a path, only what's below that path (a school whose form is on a system it shares with others). pure,
// so it's tested

const list = () => (process.env.LEFT_OUT_SITES ?? "").split(/[\s,]+/).filter(Boolean).map((a) => (/^https?:\/\//i.test(a) ? a : `https://${a}`));

const pathOf = (url: string): string => {
  try {
    return new URL(url).pathname.replace(/\/+$/, "").toLowerCase();
  } catch {
    return "";
  }
};

function under(url: string, site: string): boolean {
  const [here, there] = [hostOfUrl(url), hostOfUrl(site).replace(/^www\./, "")];
  if (!here || !there || !(here === there || here.endsWith(`.${there}`))) return false;
  const path = pathOf(site);
  return !path || `${pathOf(url)}/`.startsWith(`${path}/`);
}

export const anyLeftOut = () => list().length > 0;

/** Is one of these a site we were asked to stay off? Give it every address the school has: its website, the programme's page, its form. */
export function leftOut(urls: (string | null | undefined)[]): boolean {
  const sites = list();
  return sites.length > 0 && urls.some((u) => !!u && sites.some((s) => under(u, s)));
}
