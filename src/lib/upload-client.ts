"use client";
import { browserClient } from "@/lib/supabase/browser";
import { storageType, unreadableReason } from "@/lib/readable-file";

const MAX = 10 * 1024 * 1024;
const safeName = (name: string) => name.replace(/[^\w.\-]+/g, "_").slice(-120) || "file";

// uploads one file to the applicant's private storage and registers it for reading
export async function uploadDocument(userId: string, file: File, kind: string, applicationId?: string): Promise<string | null> {
  if (file.size > MAX) return `${file.name} is over 10 MB`;
  // a PowerPoint, a spreadsheet, an old .doc: say so now, before it uploads (drag and drop skips the picker's filter)
  const why = unreadableReason(file.name, file.type);
  if (why) return `${file.name}: ${why}`;
  const id = crypto.randomUUID();
  const path = `${userId}/${id}/${safeName(file.name)}`;
  const { error } = await browserClient().storage.from("documents").upload(path, file, { contentType: storageType(file.name, file.type) });
  if (error) return `${file.name}: ${error.message}`;
  const res = await fetch("/api/documents", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, kind, filename: file.name, storagePath: path, mime: file.type || "", size: file.size, ...(applicationId ? { applicationId } : {}) }),
  });
  if (!res.ok) return `${file.name}: ${(await res.json().catch(() => ({}))).error ?? res.statusText}`;
  return null;
}
