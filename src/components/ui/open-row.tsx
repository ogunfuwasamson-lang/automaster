"use client";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import type { Thing } from "@/lib/look-art";

// a line in a soft list (components/ui/soft) that opens something over the page. a link that ends in its id
// (/settings#whatsapp) opens it too
export function OpenRow({ id, picture, title, detail, side, heading, description, thing, wide, children }: { id?: string; picture: ReactNode; title: string; detail?: ReactNode; side?: ReactNode; heading?: string; description?: ReactNode; thing?: Thing; wide?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const look = () => void (id && window.location.hash === `#${id}` && setOpen(true));
    look();
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, [id]);
  return (
    <li id={id} className="scroll-mt-24">
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={heading ?? title}
        description={description}
        thing={thing}
        wide={wide}
        trigger={
          <button type="button" className="group flex w-full items-stretch gap-3.5 text-left">
            <span className="flex items-center">{picture}</span>
            <span className="line flex min-h-[68px] min-w-0 flex-1 items-center gap-3 border-t border-soft-line py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[16.5px] font-semibold leading-[1.25] underline-offset-4 group-hover:underline">{title}</span>
                {detail ? <span className="mt-0.5 block text-[15px] leading-[1.35] text-muted">{detail}</span> : null}
              </span>
              {side}
              <ChevronRight className="size-[18px] shrink-0 text-muted" aria-hidden />
            </span>
          </button>
        }
      >
        {children}
      </Sheet>
    </li>
  );
}
