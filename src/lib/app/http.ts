import "server-only";
import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { noteFailure } from "@/lib/caught";

// the reads the phone apps make (/api/app/v1): one answer per screen, ready to draw. everything they change goes
// through the same routes as the website (docs/APP_API.md)
export type Auth = NonNullable<Awaited<ReturnType<typeof requireUser>>>;

const PRIVATE = { "cache-control": "private, no-cache" };

// a phone opens on its saved copy and asks again, so most answers are the one it already has: those come back as an
// empty 304. null from the view: there's nothing there for this person
export async function read(req: NextRequest, view: (a: Auth) => Promise<object | null>): Promise<Response> {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "sign in first" }, { status: 401 });
  try {
    const data = await view(auth);
    if (!data) return NextResponse.json({ error: "not found" }, { status: 404 });
    const body = JSON.stringify(data);
    const tag = `W/"${createHash("sha256").update(body).digest("base64url").slice(0, 27)}"`;
    const headers = { ...PRIVATE, etag: tag, vary: "authorization" };
    if (req.headers.get("if-none-match") === tag) return new Response(null, { status: 304, headers });
    return new Response(body, { headers: { ...headers, "content-type": "application/json" } });
  } catch (e) {
    await noteFailure("appApi", e);
    return NextResponse.json({ error: "Something went wrong on our side. Try again in a minute." }, { status: 500 });
  }
}
