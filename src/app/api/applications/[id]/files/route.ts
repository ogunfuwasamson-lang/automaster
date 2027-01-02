import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { loadSheet } from "@/lib/runner";
import { sheetFile } from "@/lib/sheet-file";

export const runtime = "nodejs";

// the files that go with a signed application, for an applicant who sends it themselves (applications/[id]/send)
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const sheet = await loadSheet(auth.user.id, id);
  if (!sheet) return NextResponse.json({ error: "sign the application first" }, { status: 404 });
  return sheetFile(auth.user.id, sheet, req.nextUrl.searchParams);
}
