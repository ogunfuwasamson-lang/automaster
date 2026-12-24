import type { NextRequest } from "next/server";
import { programmeView } from "@/lib/app/explore";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// one programme on their list (the application's id)
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => programmeView(auth, id));
}
