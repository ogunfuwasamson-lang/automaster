import type { NextRequest } from "next/server";
import { documentView } from "@/lib/app/you";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// one document, and what the agents read in it
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => documentView(auth, id));
}
