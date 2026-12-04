import { Marked } from "marked";

// markdown the agents wrote from web research (the visa pack, the city guide, the pre-departure pack) rendered for
// the applicant. unlike the library (lib/markdown, our own writing), this text can carry whatever a web page put in
// front of the model, so: raw HTML is shown as text, links go only to http(s) or mailto, and images aren't loaded.
// pure, so it's tested.
const SAFE_HREF = /^(https?:\/\/|mailto:)/i;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function safeMarkdown(md: string): string {
  const m = new Marked({ gfm: true, breaks: false });
  m.use({
    renderer: {
      html({ text }) {
        return esc(text);
      },
      link({ href, tokens }) {
        const text = this.parser.parseInline(tokens);
        if (!href || !SAFE_HREF.test(href.trim())) return text;
        return `<a href="${esc(href.trim())}" target="_blank" rel="noopener noreferrer nofollow">${text}</a>`;
      },
      image({ text }) {
        return esc(text ?? "");
      },
    },
  });
  return m.parse(md.slice(0, 40_000), { async: false }) as string;
}
