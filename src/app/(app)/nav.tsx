"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { House, Send, ListChecks, Mail, FolderOpen, MessageCircle, Plane } from "lucide-react";
import { ThemeSwitch } from "@/components/theme";
import { openFeedback } from "@/components/support/userjot";
import { ThingPic } from "@/components/ui/soft";
import type { Thing } from "@/lib/look-art";

// "Your move" appears once a school has admitted them (move); on a phone it takes the shortlist's tab (busy). the bar
// holds four and "Ask" in the middle. the profile is in the account menu
const ITEMS = [
  { href: "/dashboard", label: "Home", icon: House, mobile: true },
  { href: "/move", label: "Your move", icon: Plane, mobile: true, move: true },
  { href: "/applications", label: "Applications", icon: Send, mobile: true },
  { href: "/shortlist", label: "Shortlist", icon: ListChecks, mobile: true, busy: true },
  { href: "/messages", label: "Messages", icon: Mail, mobile: true },
  { href: "/documents", label: "Documents", icon: FolderOpen, mobile: false },
];
const isOn = (path: string, href: string) => path === href || path.startsWith(href + "/");
const shown = (hasMove: boolean, mobile: boolean) => ITEMS.filter((i) => (!i.move || hasMove) && (!mobile || (i.mobile && !(hasMove && i.busy))));

// a number the page itself can correct: Home says how many things it shows, the chat how many questions wait
function useCount(event: string, first = 0): number {
  const [n, setN] = useState(first);
  useEffect(() => setN(first), [first]);
  useEffect(() => {
    const on = (e: Event) => setN(Number((e as CustomEvent).detail) || 0);
    window.addEventListener(event, on);
    return () => window.removeEventListener(event, on);
  }, [event]);
  return n;
}

const Badge = ({ n, className = "" }: { n: number; className?: string }) => (
  <span aria-hidden className={`grid place-items-center rounded-full bg-signal text-center font-[650] tabular text-white dark:text-neutral-950 ${className}`}>
    {n > 99 ? "99+" : n}
  </span>
);

// a computer's menu: pills, with a number where something waits
export function TopNav({ needsYou, unread = 0, hasMove = false }: { needsYou: number; unread?: number; hasMove?: boolean }) {
  const path = usePathname();
  const mine = useCount("ivw:home-count", needsYou);
  return (
    <nav aria-label="Main" className="hidden flex-1 items-center gap-0.5 lg:flex">
      {shown(hasMove, false).map(({ href, label }) => {
        const on = isOn(path, href);
        const n = href === "/dashboard" ? mine : href === "/messages" ? unread : 0;
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`relative inline-flex min-h-11 items-center gap-[7px] whitespace-nowrap rounded-full px-2.5 text-[15.5px] transition-colors xl:px-3.5 xl:text-[16px] ${on ? "font-[650] text-foreground" : "text-muted hover:text-foreground"}`}>
            {on && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-soft-line/45" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <span className="relative">
              {label}
              {n > 0 && <span className="sr-only">{href === "/messages" ? `, ${n} unread` : `, ${n} for you`}</span>}
            </span>
            {n > 0 && <Badge n={n} className="relative h-5 min-w-5 px-[5px] text-[12.5px]" />}
          </Link>
        );
      })}
    </nav>
  );
}

// the chat, from any page on a computer. on a phone it's the middle tab
export function AskButton() {
  const asks = useCount("ivw:chat-count");
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event("ivw:open-chat"))} className="mr-1 hidden min-h-11 items-center gap-2.5 rounded-full bg-soft-line/45 pl-[15px] pr-[18px] text-[16px] font-semibold transition-colors hover:bg-soft-line/80 lg:inline-flex">
      <MessageCircle className="size-5" strokeWidth={1.9} aria-hidden />
      <span>
        Ask<span className="max-xl:sr-only"> Ivyward</span>
      </span>
      {asks > 0 && (
        <>
          <span className="sr-only">, {asks} waiting for you</span>
          <Badge n={asks} className="h-5 min-w-5 px-[5px] text-[12.5px]" />
        </>
      )}
    </button>
  );
}

const MENU: [string, string, Thing][] = [
  ["/profile", "Profile", "idcard"],
  ["/agents", "Your agents", "home"],
  ["/logins", "School logins", "key"],
  ["/documents", "Documents", "docs"],
  ["/settings", "Settings", "shield"],
];

// enough: how many applications their credits pay for
export function UserMenu({ name, email, paused, credits = null, enough = 0 }: { name: string; email: string; paused: boolean; credits?: number | null; enough?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || email[0]?.toUpperCase() || "A";
  const line = "flex min-h-11 cursor-pointer items-center rounded-2xl px-3.5 text-[16px] font-medium outline-none transition-colors data-[highlighted]:bg-soft";
  return (
    <Menu.Root>
      <Menu.Trigger className="grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus" aria-label={`${initials}, account menu`}>
        <span className="app-me relative grid size-10 place-items-center rounded-full bg-ink text-[14px] font-[650] text-on-ink lg:size-11 lg:text-[15px]">
          {initials}
          {paused && <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full bg-stop ring-2 ring-surface" aria-hidden />}
        </span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={10} collisionPadding={12} className="menu-pop pop z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-[min(344px,calc(100vw-24px))] overflow-y-auto overscroll-contain p-2.5 outline-none">
          <div className="px-3.5 pb-3.5 pt-2.5">
            <p className="truncate font-serif text-[26px] leading-[1.1]">{name || "Your account"}</p>
            <p className="mt-1 truncate text-[15px] text-muted">{email}</p>
          </div>
          {credits !== null && (
            <Menu.Item asChild>
              <Link href="/credits" className="mb-1.5 flex min-h-[70px] items-center gap-3.5 rounded-[20px] bg-soft px-3 outline-none transition-colors data-[highlighted]:bg-soft-line/70">
                <ThingPic thing="coins" size={48} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-[650] tabular">{credits === 1 ? "1 credit" : `${credits} credits`}</span>
                  <span className={`block text-[15px] leading-[1.3] ${enough ? "text-muted" : "font-semibold text-signal"}`}>{enough ? `Enough for ${enough} application${enough === 1 ? "" : "s"}` : "Not enough for an application"}</span>
                </span>
              </Link>
            </Menu.Item>
          )}
          {MENU.map(([href, label, thing]) => (
            <Menu.Item key={href} asChild>
              <Link href={href} className="flex min-h-[54px] items-center gap-3.5 rounded-[20px] px-3 outline-none transition-colors data-[highlighted]:bg-soft">
                <ThingPic thing={thing} size={42} />
                <span className="min-w-0 flex-1 text-[16.5px] font-semibold">{label}</span>
                {href === "/agents" && paused ? <span className="text-[15px] font-semibold text-stop">Paused</span> : null}
              </Link>
            </Menu.Item>
          ))}
          <div className="mx-3.5 my-2 border-t border-soft-line" />
          <Menu.Item onSelect={() => openFeedback("feedback")} className={line}>
            Feedback and support
          </Menu.Item>
          <Menu.Item onSelect={() => openFeedback("updates")} className={line}>
            What&apos;s new
          </Menu.Item>
          {/* the menu unmounts its items when one is picked, which would cancel a form submit; sign out directly */}
          <Menu.Item
            onSelect={(e) => {
              e.preventDefault();
              fetch("/auth/signout", { method: "POST", redirect: "manual" }).finally(() => window.location.assign("/"));
            }}
            className={`${line} text-stop`}
          >
            Sign out
          </Menu.Item>
          <div className="mt-2">
            <ThemeSwitch />
          </div>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

// a phone's menu, at the bottom edge, with "Ask" in the middle (components/chat/chat-dock opens it)
export function TabBar({ needsYou, unread = 0, hasMove = false }: { needsYou: number; unread?: number; hasMove?: boolean }) {
  const path = usePathname();
  const mine = useCount("ivw:home-count", needsYou);
  const asks = useCount("ivw:chat-count");
  const tabs = shown(hasMove, true);
  const box = "relative flex min-h-12 w-full flex-col items-center justify-center gap-[3px] text-[12px] transition-colors";
  const inside = (Icon: (typeof ITEMS)[number]["icon"], label: string, n: number, note: string, on: boolean) => (
    <>
      <Icon className="size-[23px]" strokeWidth={1.8} fill={on && Icon === House ? "currentColor" : "none"} aria-hidden />
      <span>
        {label}
        {n > 0 && <span className="sr-only">{note}</span>}
      </span>
      {n > 0 && <Badge n={n} className="absolute left-[calc(50%+5px)] top-0 h-[18px] min-w-[18px] px-1 text-[11.5px] ring-2 ring-surface" />}
    </>
  );
  const tab = ({ href, label, icon }: (typeof tabs)[number]) => {
    const on = isOn(path, href);
    const n = href === "/dashboard" ? mine : href === "/messages" ? unread : 0;
    return (
      <li key={href}>
        <Link href={href} aria-current={on ? "page" : undefined} className={`${box} ${on ? "font-[650] text-foreground" : "text-muted"}`}>
          {inside(icon, label, n, href === "/messages" ? `, ${n} unread` : `, ${n} for you`, on)}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Main" className="glass fixed inset-x-0 bottom-0 z-30 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-xl grid-cols-5 px-1.5 py-1.5">
        {tabs.slice(0, 2).map(tab)}
        <li>
          <button type="button" onClick={() => window.dispatchEvent(new Event("ivw:open-chat"))} className={`${box} text-muted`}>
            {inside(MessageCircle, "Ask", asks, `, ${asks} waiting for you`, false)}
          </button>
        </li>
        {tabs.slice(2).map(tab)}
      </ul>
    </nav>
  );
}
