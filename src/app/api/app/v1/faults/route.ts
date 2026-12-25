import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { refuse, write } from "@/lib/app/write";
import { noteFailure } from "@/lib/caught";
import { RateLimiter } from "@/lib/rate-limit";

export const runtime = "nodejs";

// where the app broke on somebody's phone. only copies handed round as a file send this (the stores report on their
// own), and only places in the code, never what was on the screen. counted with the server's own failures: the operator
// hears about the first one each day
const Fault = z.object({
  app: z.enum(["android", "ios"]),
  version: z.string().max(40),
  os: z.string().max(40),
  phone: z.string().max(80),
  kind: z.enum(["crash", "stuck", "native", "memory", "start"]),
  trace: z.string().max(4000),
});
const limit = new RateLimiter(12, 24 * 3600_000);

export const POST = (req: NextRequest) =>
  write(req, Fault, async ({ user }, f) => {
    if (!limit.take(user.id)) return refuse("That's enough for today.", 429, "rate");
    // the line of ours it went through first says the most, and an email only has room for the start
    const ours = /(com\.ivyward\.[\w.$]+\([\w.]+:\d+\))/.exec(f.trace)?.[1];
    await noteFailure(`${f.app} app`, `${f.kind}${ours ? ` at ${ours}` : ""}, ${f.phone}, ${f.app} ${f.os}, app ${f.version}\n${f.trace}`);
    return { ok: true };
  });
