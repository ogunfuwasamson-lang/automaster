"use client";
import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { bigOf, type Thing } from "@/lib/look-art";

// something that opens over the page: a card in the middle on a computer, a sheet from the bottom edge on a phone
export function Sheet({ open, onOpenChange, trigger, title, description, thing, children, wide = false }: { open?: boolean; onOpenChange?: (o: boolean) => void; trigger?: ReactNode; title: string; description?: ReactNode; thing?: Thing; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <Dialog.Trigger asChild>{trigger}</Dialog.Trigger> : null}
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-shade fixed inset-0 z-50 bg-black/45" />
        <Dialog.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          className={`sheet fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-[28px] bg-surface px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-5 outline-none md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:max-h-[calc(100dvh-48px)] md:w-[calc(100vw-48px)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-[28px] md:p-8 ${wide ? "md:max-w-3xl" : "md:max-w-[540px]"}`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 pt-1">
              <Dialog.Title className="font-serif text-[28px] leading-[1.08] md:text-[32px]">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-2 max-w-[46ch] text-[16px] leading-[1.4] text-muted">{description}</Dialog.Description> : null}
            </div>
            <div className="flex shrink-0 items-start gap-2">
              {thing ? <img src={bigOf(thing)} alt="" className="h-[84px] w-auto max-sm:hidden" /> : null}
              <Dialog.Close className="grid size-11 place-items-center rounded-full bg-soft transition-colors hover:bg-soft-line/70" aria-label="Close">
                <X className="size-5" aria-hidden />
              </Dialog.Close>
            </div>
          </div>
          <div className="mt-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
