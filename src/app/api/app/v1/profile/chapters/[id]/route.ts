import type { NextRequest } from "next/server";
import { chapterView } from "@/lib/app/you";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// one chapter of questions a form may ask
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => chapterView(auth, id));
}
