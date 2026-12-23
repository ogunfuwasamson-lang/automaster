import type { NextRequest } from "next/server";
import { reportView } from "@/lib/app/you";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// one Monday report
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => reportView(auth, id));
}
