import type { NextRequest } from "next/server";
import { threadView } from "@/lib/app/inbox";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// one conversation
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => threadView(auth, id));
}
