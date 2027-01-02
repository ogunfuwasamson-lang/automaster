"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, FileUp, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { uploadDocument } from "@/lib/upload-client";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { DOC_KINDS, guessKind } from "@/lib/doc-kinds";
import { DriveImport } from "./drive-import";
import { READABLE_ACCEPT } from "@/lib/readable-file";

const KINDS = DOC_KINDS;

export function Uploader({ userId, pickerKey = "" }: { userId: string; pickerKey?: string }) {
  // "auto": several files at once, each filed by its name and checked by the agent that reads it
  const [kind, setKind] = useState<string>("auto");
  const [busy, setBusy] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  const router = useRouter();

  async function upload(files: FileList | File[] | null) {
    const list = files ? Array.from(files) : [];
    if (!list.length) return;
    let ok = 0;
    for (const file of list) {
      setBusy(file.name);
      const err = await uploadDocument(userId, file, kind === "auto" ? guessKind(file.name, 1) : kind);
      if (err) toast.error(err);
      else ok++;
    }
    setBusy(null);
    if (input.current) input.current.value = "";
    if (cam.current) cam.current.value = "";
    if (ok) toast.success(ok === 1 ? "Uploaded. Reading it now." : `${ok} files uploaded. Reading them now.`);
    router.refresh();
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        upload(e.dataTransfer.files);
      }}
      className={`rounded-[28px] p-5 transition-[background-color,box-shadow] [--quiet:var(--surface)] md:flex md:items-center md:justify-between md:gap-10 md:p-8 ${over ? "bg-soft-line shadow-[inset_0_0_0_2px_var(--foreground)]" : "bg-soft"}`}
    >
      <div className="min-w-0">
        <h2 className="font-serif text-[27px] leading-[1.08] md:text-[34px]">{busy ? "Adding it" : <><span className="max-md:hidden">Drop your files here</span><span className="md:hidden">Add your files</span></>}</h2>
        <p className="mt-1.5 max-w-[46ch] text-[16px] leading-[1.4] text-muted">{busy ? busy : "PDF, Word or photos, up to 10 MB each. Add several at once: your agents work out which is which."}</p>
      </div>
      <div className="mt-5 grid shrink-0 gap-2 md:mt-0 md:w-[330px]">
        <Button size="lg" disabled={!!busy} onClick={() => input.current?.click()}>
          {busy ? <LoaderCircle className="size-[18px] animate-spin" aria-hidden /> : <FileUp className="size-[18px]" aria-hidden />}
          Choose files
        </Button>
        <Button size="lg" variant="secondary" disabled={!!busy} onClick={() => cam.current?.click()} className="md:hidden">
          <Camera className="size-[18px]" aria-hidden />
          Take a photo
        </Button>
        <DriveImport userId={userId} kind={kind === "auto" ? "other" : kind} onDone={() => router.refresh()} pickerKey={pickerKey} />
        <Select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="What kind of document" className="!h-11 !rounded-full !bg-transparent text-[15.5px] text-muted">
          <option value="auto">Work out what it is for me</option>
          {KINDS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </Select>
      </div>
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => upload(e.target.files)} />
      <input ref={input} type="file" multiple accept={READABLE_ACCEPT} className="hidden" onChange={(e) => upload(e.target.files)} />
    </div>
  );
}
