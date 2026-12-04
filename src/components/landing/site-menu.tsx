"use client";
import Link from "next/link";
import { useRef } from "react";
import { ArrowRight, ChevronRight, Menu, MessageCircle, X } from "lucide-react";
import { Wordmark } from "@/components/wordmark";
import { SocialLinks } from "@/components/landing/social-icons";
import { whatsappStartUrl } from "@/components/landing/whatsapp-start";
import { SITE_NAV } from "@/components/landing/site-nav";

// the phone's menu: a full-screen sheet (a native modal dialog, so focus stays inside and Escape closes it)
export function SiteMenu({ signedIn }: { signedIn: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  return (
    <>
      <button
        type="button"
        aria-label="Open the menu"
        aria-haspopup="dialog"
        onClick={() => ref.current?.showModal()}
        className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-foreground md:hidden"
      >
        <Menu className="size-[18px]" aria-hidden />
      </button>
      <dialog
        ref={ref}
        aria-label="Menu"
        className="m-0 h-dvh max-h-none w-full max-w-none bg-surface p-0 text-foreground backdrop:bg-black/20 open:flex open:flex-col md:hidden"
      >
        <div className="flex h-16 shrink-0 items-center justify-between pl-5 pr-3">
          <Wordmark />
          <button type="button" aria-label="Close the menu" onClick={close} className="grid size-11 place-items-center rounded-full border border-line">
            <X className="size-[18px]" aria-hidden />
          </button>
        </div>
        <nav aria-label="Main" className="px-5 pt-2">
          {SITE_NAV.map(([href, label]) => (
            <Link key={href} href={href} onClick={close} className="flex min-h-16 items-center justify-between border-b border-line font-display text-[27px]">
              {label}
              <ChevronRight className="size-5 text-muted" aria-hidden />
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-2.5 p-5 pb-4">
          {signedIn ? (
            <Link href="/dashboard" onClick={close} className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full bg-ink text-[16px] font-semibold text-on-ink">
              Open Ivyward <ArrowRight className="size-4" aria-hidden />
            </Link>
          ) : (
            <>
              <Link href="/login?mode=signup" onClick={close} className="inline-flex min-h-[54px] items-center justify-center gap-2 rounded-full bg-ink text-[16px] font-semibold text-on-ink">
                Start free <ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link href="/login" onClick={close} className="inline-flex min-h-[54px] items-center justify-center rounded-full border border-line text-[16px] font-semibold">
                Sign in
              </Link>
            </>
          )}
          <a href={whatsappStartUrl()} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center justify-center gap-2 text-[15px] font-semibold">
            <MessageCircle className="size-[17px]" aria-hidden /> Or start on WhatsApp
          </a>
        </div>
        <div className="flex justify-center border-t border-line px-5 pb-8 pt-[18px]">
          <SocialLinks />
        </div>
      </dialog>
    </>
  );
}
