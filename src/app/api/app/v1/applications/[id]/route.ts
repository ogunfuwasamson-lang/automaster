import type { NextRequest } from "next/server";
import { applicationView } from "@/lib/app/applications";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// one application
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => applicationView(auth, id));
}
