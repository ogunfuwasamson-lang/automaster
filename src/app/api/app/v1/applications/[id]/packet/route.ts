import type { NextRequest } from "next/server";
import { packetView } from "@/lib/app/applications";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// what they read before they sign
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => packetView(auth, id));
}
