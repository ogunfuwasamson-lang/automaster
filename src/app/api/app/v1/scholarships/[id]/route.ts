import type { NextRequest } from "next/server";
import { scholarshipView } from "@/lib/app/explore";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// one scholarship on their list
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return read(req, (auth) => scholarshipView(auth, id));
}
