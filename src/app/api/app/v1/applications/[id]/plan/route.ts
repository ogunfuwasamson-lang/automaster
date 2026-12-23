import type { NextRequest } from "next/server";
import { planView } from "@/lib/app/applications";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// the agents' plan for this school
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => planView(auth, id));
}
