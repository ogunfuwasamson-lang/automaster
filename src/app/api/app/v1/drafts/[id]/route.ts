import type { NextRequest } from "next/server";
import { draftView } from "@/lib/app/inbox";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// one email the agents wrote, before it goes
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => draftView(auth, id));
}
