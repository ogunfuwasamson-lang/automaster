// the practice form (phone/demo) on a real address, for the tests: the made-up school behind node's own web server, and
// Ivyward's stand-in answering the way a network does
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { demoIvyward, type Ivyward as Server } from "../phone/demo/ivyward";
import { demoSchool, type School as Site } from "../phone/demo/school";

export { SHEET } from "../phone/demo/ivyward";
export const PASSPORT = "B50017384";
// what the student answers when the app asks for the boxes agents leave alone
export const OWN: Record<string, string> = { number: PASSPORT, date: "2031-08-04", choice: "Nigeria", signature: "Ada Chiamaka Okafor", text: "Lagos" };
export const CARD = "4242 4242 4242 4242";

export type School = Site & { origin: string; close(): Promise<void> };
export async function school(): Promise<School> {
  const read = (req: IncomingMessage) => new Promise<Buffer>((ok) => { const b: Buffer[] = []; req.on("data", (c) => b.push(c)); req.on("end", () => ok(Buffer.concat(b))); });
  const site = demoSchool();
  const server = createServer(async (req, res) => {
    const r = site.handle({ method: req.method ?? "GET", path: req.url ?? "/", type: req.headers["content-type"] ?? "", body: (await read(req)).toString("latin1") });
    res.writeHead(r.status, { "content-type": r.type, "cache-control": "no-store", ...(r.location ? { location: r.location } : {}) });
    res.end(r.body);
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  return Object.assign(site, {
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => new Promise<void>((ok) => { server.closeAllConnections(); server.close(() => ok()); }),
  });
}

export type Ivyward = Omit<Server, "api" | "file"> & {
  api(path: string, o?: { method?: string; body?: unknown }): Promise<{ status: number; body: unknown }>;
  file(path: string): { name: string; mime: string; bytes: Uint8Array };
};
export function ivyward(site: School, over: Parameters<typeof demoIvyward>[2] = {}): Ivyward {
  const s = demoIvyward(site, () => site.origin, over);
  const { api, file } = s;
  return Object.assign(s, {
    api: async (path: string, o?: { method?: string; body?: unknown }) => api(path, o),
    file: (path: string) => { const f = file(path); return { name: f.name, mime: f.mime, bytes: new TextEncoder().encode(f.text) }; },
  }) as unknown as Ivyward;
}
