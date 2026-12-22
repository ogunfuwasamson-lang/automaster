// the "stop these emails" links. Mail scanners and link previews open every link in an email, so opening one must not
// change anything (audit, dec 2026): the page asks, and its button (a POST) does it. Mail apps' own unsubscribe button
// sends the POST directly, which the List-Unsubscribe-Post header tells them they may. Pure, so it's tested.

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// the headers for an email with a stop link. one-click only for our own endpoints: a link to Settings needs a sign-in
export function unsubscribeHeaders(url: string | undefined): Record<string, string> {
  if (!url) return {};
  const oneClick = /^https:\/\/[^/]+\/api\/(email\/news|alerts\/unsubscribe)\?/.test(url);
  return { "List-Unsubscribe": `<${url}>`, ...(oneClick ? { "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : {}) };
}

// did a person press the button on our page (they get a page back), or did a mail app send its one-click request?
export const fromOurPage = (body: string) => new URLSearchParams(body).get("confirm") === "1";

export function unsubscribePage(p: { title: string; body: string; button?: string; link?: { href: string; label: string } }): string {
  const button = p.button
    ? `<form method="post" style="margin:0 0 20px"><input type="hidden" name="confirm" value="1"><button type="submit" style="font:inherit;font-weight:500;min-height:44px;padding:10px 20px;border:0;border-radius:8px;background:#18181b;color:#fff;cursor:pointer">${esc(p.button)}</button></form>`
    : "";
  const link = p.link ? `<a href="${esc(p.link.href)}" style="color:#9b2c4e">${esc(p.link.label)}</a>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ivyward emails</title><meta name="robots" content="noindex"></head><body style="margin:0;background:#fafafa;font:16px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b"><main style="max-width:520px;margin:12vh auto;padding:0 20px"><h1 style="font:400 28px Georgia,serif;margin:0 0 12px">${esc(p.title)}</h1><p style="color:#52525b;margin:0 0 20px">${esc(p.body)}</p>${button}${link}</main></body></html>`;
}
