import { describe, it, expect } from "vitest";
import { sniffFile, unreadableReason, unreadableBytesReason } from "@/lib/readable-file";
import { toBlocks, unreadableFrom, Unreadable } from "@/agents/intake";

const bytes = (...xs: number[]) => Buffer.from(xs);

describe("which files the agents can read", () => {
  it("accepts PDF, Word, photos and text by name or type", () => {
    expect(unreadableReason("CV.pdf", "")).toBeNull();
    expect(unreadableReason("cv1[1].docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBeNull();
    expect(unreadableReason("IMG_2041.JPG", "")).toBeNull();
    expect(unreadableReason("notes.txt", "text/plain")).toBeNull();
    expect(unreadableReason("scan", "")).toBeNull(); // no name or type to go on: the reader checks the bytes
  });

  it("says what to upload instead of a PowerPoint, a spreadsheet or an old .doc", () => {
    expect(unreadableReason("degdriy docmnt.pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation")).toMatch(/slide presentation\. Save it as a PDF/);
    expect(unreadableReason("grades.xlsx", "")).toMatch(/spreadsheet/);
    expect(unreadableReason("CV.doc", "application/msword")).toMatch(/older Word file \(\.doc\)/);
    expect(unreadableReason("photo.heic", "image/heic")).toMatch(/HEIC/);
    expect(unreadableReason("files.zip", "application/zip")).toMatch(/Unzip it/);
  });

  it("tells a file's real type from its first bytes", () => {
    expect(sniffFile(Buffer.from("%PDF-1.7\n..."))).toBe("pdf");
    expect(sniffFile(bytes(0x50, 0x4b, 0x03, 0x04, 1, 2))).toBe("zip");
    expect(sniffFile(bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0))).toBe("ole");
    expect(sniffFile(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("jpeg");
    expect(sniffFile(Buffer.from("Ada Obi\nCurriculum vitae\nLagos"))).toBe("text");
    expect(sniffFile(Buffer.alloc(0))).toBe("empty");
    expect(unreadableBytesReason("ole", "cv.docx", "")).toMatch(/older Word file/);
  });
});

describe("reading a file", () => {
  it("reads a PDF that was named .docx as a PDF", async () => {
    const blocks = await toBlocks(Buffer.from("%PDF-1.4 fake"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "cv.docx");
    expect(blocks[0]).toMatchObject({ type: "document", source: { media_type: "application/pdf" } });
  });

  it("gives a plain answer for a Word file that isn't really one, instead of a zip error", async () => {
    const e = await toBlocks(bytes(0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "cv1[1].docx").catch((x) => x);
    expect(e).toBeInstanceOf(Unreadable);
    expect(unreadableFrom(e)).toMatch(/Word file looks damaged/);
  });

  it("gives a plain answer for a PowerPoint and an empty file", async () => {
    const pptx = await toBlocks(bytes(0x50, 0x4b, 0x03, 0x04, 0, 0), "application/vnd.openxmlformats-officedocument.presentationml.presentation", "deck.pptx").catch((x) => x);
    expect(unreadableFrom(pptx)).toMatch(/slide presentation/);
    expect(unreadableFrom(await toBlocks(Buffer.alloc(0), "application/pdf", "cv.pdf").catch((x) => x))).toMatch(/empty/);
  });

  it("reads a Word 'web page' file as its words", async () => {
    const blocks = await toBlocks(Buffer.from("<html><body><p>Ada Obi</p><p>BSc Economics, University of Lagos</p></body></html>"), "", "cv.doc");
    expect(blocks[0]).toMatchObject({ type: "document", source: { type: "text" } });
    expect(JSON.stringify(blocks[0])).not.toContain("<p>");
  });

  it("treats a PDF the model can't open as unreadable, and other errors as worth another try", () => {
    expect(unreadableFrom(new Error("400 invalid_request_error: The PDF specified is password protected."))).toMatch(/password-protected/);
    expect(unreadableFrom(new Error("529 overloaded_error"))).toBeNull();
  });
});
