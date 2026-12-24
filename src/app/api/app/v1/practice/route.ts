import type { NextRequest } from "next/server";
import { read } from "@/lib/app/http";
import { practiceView } from "@/lib/app/you";

export const runtime = "nodejs";

// the practice interviews they've done: all of them, or one application's
export function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("application");
  return read(req, (auth) => practiceView(auth, id && /^[0-9a-f-]{36}$/i.test(id) ? id : null));
}
