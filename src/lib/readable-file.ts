// Which files Ivyward's agents can read: PDF, Word (.docx), photos (PNG, JPEG, GIF, WebP) and plain text
// (agents/intake toBlocks). A file is checked by its name before a web upload starts (lib/upload-client), again when
// it's registered (lib/document-register), and by its own bytes when it's read (sniffFile below). Anything else gets
// a plain answer saying what to upload instead, rather than three retries and an operator alert (29 Nov 2026: a
// PowerPoint and a Word file that wasn't really one did exactly that).
// No server-only imports here: the uploaders use it in the browser.

export const READABLE_ACCEPT = ".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.gif,.webp,application/pdf,image/png,image/jpeg,image/gif,image/webp";

export const UPLOAD_INSTEAD = "Upload it as a PDF, a Word file (.docx), a photo (JPG or PNG) or a text file.";

const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "webp"];

function extOf(filename: string): string {
  const name = filename.toLowerCase().trim();
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1) : "";
}

// null: readable (or can't tell from the name, so the reader decides from the bytes). Otherwise one or two
// sentences for the applicant: what the file is and what to upload instead.
export function unreadableReason(filename: string, mime: string): string | null {
  const ext = extOf(filename);
  const m = (mime || "").toLowerCase().split(";")[0].trim();
  if (!ext && !m) return null;
  if (m === "application/pdf" || ext === "pdf") return null;
  if (/^image\/(png|jpeg|gif|webp)$/.test(m) || IMAGE_EXT.includes(ext)) return null;
  if (ext === "docx" || m.includes("wordprocessingml")) return null;
  if (m.startsWith("text/") || ext === "txt" || ext === "md") return null;
  return reasonFor(ext, m);
}

// the type to store a readable file under. phones and Windows often leave a file's type empty (or call it a generic
// "octet-stream"), and storage takes only the kinds the agents read (supabase/migrations/0056), so the name decides then
const TYPE_OF: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
  md: "text/markdown",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};
export function storageType(filename: string, mime: string): string {
  const m = (mime || "").toLowerCase().split(";")[0].trim();
  const byName = TYPE_OF[extOf(filename)];
  if (byName) return byName;
  return Object.values(TYPE_OF).includes(m) ? m : m.startsWith("text/") ? "text/plain" : m || "application/pdf";
}

function reasonFor(ext: string, m: string): string {
  if (ext === "doc" || m === "application/msword") return "This is an older Word file (.doc). Open it in Word or Google Docs, save it as .docx or PDF, and upload that.";
  if (["ppt", "pptx", "key", "odp"].includes(ext) || /presentation|powerpoint|keynote/.test(m)) return "This is a slide presentation. Save it as a PDF and upload that.";
  if (["xls", "xlsx", "numbers", "ods"].includes(ext) || /spreadsheet|excel/.test(m)) return "This is a spreadsheet. Save it as a PDF and upload that.";
  if (["heic", "heif"].includes(ext) || /heic|heif/.test(m)) return "This is an iPhone photo format (HEIC). Take a screenshot of it or save it as JPG, and upload that.";
  if (ext === "pages") return "This is a Pages file. Export it as PDF or Word (.docx) and upload that.";
  if (ext === "odt" || m.includes("opendocument.text")) return "This is an OpenDocument file. Save it as .docx or PDF and upload that.";
  if (["zip", "rar", "7z"].includes(ext) || /zip|compressed|rar/.test(m)) return `This is a compressed folder. Unzip it and upload the files inside one by one. ${UPLOAD_INSTEAD}`;
  return `This kind of file can't be read. ${UPLOAD_INSTEAD}`;
}

export type Sniffed = "empty" | "pdf" | "png" | "jpeg" | "gif" | "webp" | "zip" | "ole" | "text" | "unknown";

// what a file really is, from its first bytes (a "CV.docx" can be an old .doc, a PDF, or a web page Word saved)
export function sniffFile(b: Uint8Array): Sniffed {
  if (!b.length) return "empty";
  const head = (n: number) => String.fromCharCode(...b.subarray(0, Math.min(n, b.length)));
  const at = (sig: number[], off = 0) => sig.every((v, i) => b[off + i] === v);
  if (head(1024).includes("%PDF-")) return "pdf";
  if (at([0x89, 0x50, 0x4e, 0x47])) return "png";
  if (at([0xff, 0xd8, 0xff])) return "jpeg";
  if (head(4) === "GIF8") return "gif";
  if (head(4) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP") return "webp";
  if (at([0x50, 0x4b, 0x03, 0x04])) return "zip"; // .docx, .pptx, .xlsx are zip files
  if (at([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "ole"; // .doc, .ppt, .xls before 2007
  // text: no NUL bytes and almost all printable in the first 4 KB (UTF-8 multi-byte characters count as printable)
  const sample = b.subarray(0, 4096);
  let odd = 0;
  for (const c of sample) {
    if (c === 0) return "unknown";
    if (c < 9 || (c > 13 && c < 32) || c === 127) odd++;
  }
  return odd / sample.length < 0.02 ? "text" : "unknown";
}

// the answer for a file whose bytes aren't something the agents read
export function unreadableBytesReason(kind: Sniffed, filename: string, mime: string): string {
  const ext = extOf(filename);
  const m = (mime || "").toLowerCase();
  if (kind === "empty") return "The file is empty. Upload it again, or upload a PDF copy.";
  if (kind === "ole") {
    if (["ppt", "pptx"].includes(ext) || /presentation|powerpoint/.test(m)) return reasonFor("ppt", "");
    if (["xls", "xlsx"].includes(ext) || /spreadsheet|excel/.test(m)) return reasonFor("xls", "");
    return reasonFor("doc", "");
  }
  if (kind === "zip" && (ext === "docx" || m.includes("wordprocessingml")))
    return "This Word file looks damaged, so it can't be opened. Open it in Word or Google Docs, save it again as .docx or PDF, and upload that.";
  return unreadableReason(filename, mime) ?? `This file can't be opened. It may be damaged, or not the kind of file its name says. ${UPLOAD_INSTEAD}`;
}
