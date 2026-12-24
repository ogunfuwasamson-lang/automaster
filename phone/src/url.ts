// the app's JavaScript engine has the language but not the browser around it: no URL. the form engine only reads
// addresses (host, path, one or two query values) and joins a relative one now and then, so this small version does
// that and nothing more. tests/phone-engine.test.ts holds it to the real one
const ABSOLUTE = /^([a-z][a-z0-9+.-]*):(\/\/)?/i;
const PORTS: Record<string, string> = { "http:": "80", "https:": "443" };

const dec = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, " "));
  } catch {
    return s;
  }
};

export class TinyParams {
  private readonly list: [string, string][];
  constructor(q: string) {
    this.list = q
      .replace(/^\?/, "")
      .split("&")
      .filter(Boolean)
      .map((kv) => {
        const i = kv.indexOf("=");
        return i < 0 ? [dec(kv), ""] : [dec(kv.slice(0, i)), dec(kv.slice(i + 1))];
      });
  }
  get(k: string) {
    return this.list.find(([n]) => n === k)?.[1] ?? null;
  }
  getAll(k: string) {
    return this.list.filter(([n]) => n === k).map(([, v]) => v);
  }
  has(k: string) {
    return this.list.some(([n]) => n === k);
  }
}

// "/a/b/../c" -> "/a/c"
function tidy(path: string) {
  const out: string[] = [];
  const parts = path.split("/");
  parts.forEach((p, i) => {
    const last = i === parts.length - 1;
    if (p === "..") {
      if (out.length > 1) out.pop();
      if (last) out.push("");
    } else if (p === ".") {
      if (last) out.push("");
    } else out.push(p);
  });
  const s = out.join("/");
  return s.startsWith("/") ? s : "/" + s;
}

export class TinyURL {
  protocol = "";
  hostname = "";
  port = "";
  pathname = "";
  search = "";
  hash = "";
  readonly searchParams: TinyParams;
  constructor(input: string, base?: string | TinyURL) {
    let raw = String(input).trim();
    const abs = ABSOLUTE.exec(raw);
    if (!abs) {
      if (base === undefined) throw new TypeError(`Invalid URL: ${raw}`);
      const b = typeof base === "string" ? new TinyURL(base) : base;
      if (!b.hostname) throw new TypeError(`Invalid URL: ${raw}`);
      if (raw.startsWith("//")) raw = b.protocol + raw;
      else if (raw.startsWith("/")) raw = b.origin + raw;
      else if (raw.startsWith("?")) raw = b.origin + b.pathname + raw;
      else if (raw.startsWith("#") || !raw) raw = b.origin + b.pathname + b.search + raw;
      else raw = b.origin + b.pathname.replace(/[^/]*$/, "") + raw;
    }
    const m = /^([a-z][a-z0-9+.-]*):(.*)$/i.exec(raw)!;
    this.protocol = m[1].toLowerCase() + ":";
    let rest = m[2];
    const h = rest.indexOf("#");
    if (h >= 0) {
      this.hash = rest.length > h + 1 ? rest.slice(h) : "";
      rest = rest.slice(0, h);
    }
    const q = rest.indexOf("?");
    if (q >= 0) {
      this.search = rest.length > q + 1 ? rest.slice(q) : "";
      rest = rest.slice(0, q);
    }
    if (PORTS[this.protocol]) {
      // browsers read "https:\\host\path" and "https:/host" as the same address
      const a = /^[/\\]*([^/\\]*)(.*)$/.exec(rest)!;
      const auth = a[1].slice(a[1].lastIndexOf("@") + 1);
      const p = /^(\[[^\]]*\]|[^:]*)(?::(\d*))?$/.exec(auth);
      if (!p || !p[1] || /[\s<>^|%]/.test(p[1])) throw new TypeError(`Invalid URL: ${raw}`);
      this.hostname = p[1].toLowerCase();
      this.port = p[2] && p[2] !== PORTS[this.protocol] ? p[2] : "";
      this.pathname = tidy(a[2].replace(/\\/g, "/") || "/").replace(/[ "<>`{}]/g, (c) => encodeURIComponent(c));
    } else this.pathname = rest;
    this.searchParams = new TinyParams(this.search);
  }
  get host() {
    return this.hostname + (this.port ? ":" + this.port : "");
  }
  get origin() {
    return PORTS[this.protocol] ? `${this.protocol}//${this.host}` : "null";
  }
  get href() {
    return (PORTS[this.protocol] ? this.origin : this.protocol) + this.pathname + this.search + this.hash;
  }
  toString() {
    return this.href;
  }
}
