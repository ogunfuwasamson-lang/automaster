import type { NextRequest } from "next/server";
import { essayView } from "@/lib/app/applications";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// one essay (an artifact's id)
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => essayView(auth, id));
}
