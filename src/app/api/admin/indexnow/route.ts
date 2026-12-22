import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/staff";
import { publicUrls, submitIndexNow } from "@/lib/indexnow";

// staff: send every public page to IndexNow now (the worker also sends new and changed pages daily)
export async function GET() {
  const auth = await requireStaff();
  if (auth instanceof NextResponse) return auth;
  const urls = publicUrls();
  const r = await submitIndexNow(urls).catch((e) => ({ ok: false, status: 0, count: 0, error: String(e) }));
  return NextResponse.json({ ...r, urls });
}
