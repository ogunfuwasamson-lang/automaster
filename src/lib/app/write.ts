import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type * as z from "zod/v4";
import type { Auth } from "@/lib/app/http";
import { noteFailure } from "@/lib/caught";
import { requireUser } from "@/lib/supabase/server";

// the few things only a phone app sends: signing in, its alerts, what it bought. everything else it changes goes
// through the website's own routes (docs/APP_API.md)
export async function write<S extends z.ZodType>(req: NextRequest, body: S, act: (a: Auth, b: z.infer<S>) => Promise<Response | object>): Promise<Response> {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "sign in first" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad request" }, { status: 400 });
  try {
    const out = await act(auth, parsed.data);
    return out instanceof Response ? out : NextResponse.json(out, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    await noteFailure("appApi", e);
    return NextResponse.json({ error: "Something went wrong on our side. Try again in a minute." }, { status: 500 });
  }
}
export const refuse = (error: string, status: number, code?: string) => NextResponse.json({ error, ...(code ? { code } : {}) }, { status });
