import "server-only";
import { NextResponse } from "next/server";
import { admin } from "@/lib/supabase/admin";
import type { FillSheet } from "@/lib/fillsheet";
import { textPdf, toAscii } from "@/lib/pdf";
import { fitFile } from "@/lib/file-fit";

// a file's name in the download. a header only takes plain letters, and refuses the whole answer for a name with others
// ("CV – Ada.pdf", a name in Arabic), so it goes in twice: plain, and the way they wrote it
export function attachment(name: string): string {
  const own = name.replace(/\p{Cs}/gu, "");
  const ext = own.match(/\.[a-z0-9]{1,5}$/i)?.[0] ?? "";
  const plain = toAscii(own).replace(/["\\\n]/g, "").trim();
  const safe = plain && plain !== ext ? plain : `document${ext}`;
  return `attachment; filename="${safe}"${safe === own ? "" : `; filename*=UTF-8''${encodeURIComponent(own).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`}`;
}

// one file from a fill sheet: an approved essay as a PDF, or a document, made to fit the school's box when asked
// (?pdf=1: the box only takes PDF; ?image=1: only pictures; ?max=bytes: its size limit). for the extension and the phone
// (api/runner/file), and for an applicant who sends the application themselves (api/applications/[id]/files)
export async function sheetFile(userId: string, sheet: FillSheet, q: URLSearchParams): Promise<NextResponse> {
  const artifact = q.get("artifact");
  if (artifact) {
    const e = sheet.essays.find((x) => x.artifact_id === artifact);
    if (!e) return NextResponse.json({ error: "not an approved essay" }, { status: 404 });
    const name = sheet.files.find((f) => f.key === `essay:${artifact}`)?.filename ?? "essay.pdf";
    return new NextResponse(new Uint8Array(textPdf(e.title, e.text)), { headers: { "content-type": "application/pdf", "content-disposition": attachment(name), "cache-control": "private, no-store" } });
  }

  const docId = q.get("document");
  if (!docId || !sheet.files.some((f) => f.url.includes(`document=${docId}`))) return NextResponse.json({ error: "not found" }, { status: 404 });
  const db = admin();
  const { data: doc } = await db.from("documents").select("storage_path, filename, mime_type").eq("id", docId).eq("user_id", userId).maybeSingle();
  if (!doc) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { data: blob, error } = await db.storage.from("documents").download(doc.storage_path);
  if (error || !blob) return NextResponse.json({ error: "couldn't read the file" }, { status: 500 });
  const f = { name: doc.filename as string, mime: (doc.mime_type as string | null) ?? "application/octet-stream", buffer: Buffer.from(await blob.arrayBuffer()) };
  const max = Number(q.get("max") ?? "");
  const want = { pdf: q.get("pdf") === "1", image: q.get("image") === "1", maxBytes: Number.isFinite(max) && max > 0 ? max : null };
  const out = want.pdf || want.image || want.maxBytes ? await fitFile(f, want) : f;
  return new NextResponse(new Uint8Array(out.buffer), {
    headers: { "content-type": out.mime, "content-disposition": attachment(out.name), "cache-control": "private, no-store" },
  });
}
