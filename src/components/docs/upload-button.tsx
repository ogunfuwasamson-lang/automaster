"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, FileUp, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { buttonClass } from "@/components/ui/button";
import { uploadDocument } from "@/lib/upload-client";
import { READABLE_ACCEPT } from "@/lib/readable-file";

const ACCEPT = READABLE_ACCEPT;

// upload one or more files as `kind`, plus (on phones) a camera button: a photo of a certificate is enough for
// the agents to read it. refreshes the page when done so checklists tick over.
export function UploadButtons({ userId, kind, label = "Upload", compact = false, applicationId, done }: { userId: string; kind: string; label?: string; compact?: boolean; applicationId?: string; done?: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  const router = useRouter();
  async function upload(list: FileList | null) {
    const files = list ? Array.from(list) : [];
    if (!files.length) return;
    let ok = 0;
    for (const f of files) {
      setBusy(f.name);
      const err = await uploadDocument(userId, f, kind, applicationId);
      if (err) toast.error(err);
      else ok++;
    }
    setBusy(null);
    if (file.current) file.current.value = "";
    if (cam.current) cam.current.value = "";
    if (ok) toast.success(done ?? (ok === 1 ? "Uploaded. Your agents are reading it." : `${ok} files uploaded. Your agents are reading them.`));
    router.refresh();
  }
  const btn = buttonClass("secondary", compact ? "sm" : "md", compact ? "!min-h-10" : "");
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className={btn} disabled={!!busy} onClick={() => file.current?.click()}>
        {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <FileUp className="size-4" aria-hidden />}
        {busy ? "Uploading…" : label}
      </button>
      {/* phones open the camera; on a computer this is the same file picker, so it's hidden there */}
      <button type="button" className={`${btn} sm:hidden`} disabled={!!busy} onClick={() => cam.current?.click()}>
        <Camera className="size-4" aria-hidden />
        Take a photo
      </button>
      <input ref={file} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => upload(e.target.files)} />
      <input ref={cam} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => upload(e.target.files)} />
    </span>
  );
}

// the line under every upload: who sees the files, and that they can go
export function DocTrust({ className = "" }: { className?: string }) {
  return (
    <p className={`max-w-[70ch] text-[15px] leading-[1.4] text-muted ${className}`}>
      Only you, your agents and the schools you sign for see your files. You can delete any of them in{" "}
      <a href="/documents" className="underline decoration-current/30 underline-offset-4 hover:text-foreground">
        Documents
      </a>
      .
    </p>
  );
}
