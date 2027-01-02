import { NextResponse, type NextRequest } from "next/server";
import { loadSheet, runnerUser } from "@/lib/runner";
import { sheetFile } from "@/lib/sheet-file";

export const runtime = "nodejs";

// serves the applicant's own documents and approved essays (as pdf) to their extension
export async function GET(req: NextRequest) {
  const uid = await runnerUser(req);
  if (!uid) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const q = req.nextUrl.searchParams;
  const sheet = await loadSheet(uid, q.get("application") ?? "");
  if (!sheet) return NextResponse.json({ error: "no approved packet" }, { status: 404 });
  return sheetFile(uid, sheet, q);
}
