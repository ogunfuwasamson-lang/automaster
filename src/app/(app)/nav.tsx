"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { House, Send, ListChecks, Mail, UserRound, FolderOpen, Settings, LogOut, CirclePause, Coins, KeyRound, MessageCircle, MessageSquareText, Sparkles, Plane } from "lucide-react";
import { ThemeSwitch } from "@/components/theme";
import { openFeedback } from "@/components/support/userjot";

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
          <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`relative inline-flex min-h-11 items-center gap-[7px] rounded-full px-3.5 text-[16px] transition-colors ${on ? "font-[650] text-foreground" : "text-muted hover:text-foreground"}`}>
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
      Ask Ivyward
      {asks > 0 && (
        <>
          <span className="sr-only">, {asks} waiting for you</span>
          <Badge n={asks} className="h-5 min-w-5 px-[5px] text-[12.5px]" />
        </>
      )}
    </button>
  );
}

export function UserMenu({ name, email, paused, needsYou = 0, credits = null, low = false }: { name: string; email: string; paused: boolean; needsYou?: number; credits?: number | null; low?: boolean }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || email[0]?.toUpperCase() || "A";
  const items: [string, string, string, typeof Settings, string][] = [
    ["/profile", "Profile", "Your record and form details", UserRound, "border border-line text-muted"],
    ["/agents", "Your agents", "What they're doing, and what they did", Sparkles, "border border-line text-muted"],
    ["/logins", "School logins", "Accounts agents made for you", KeyRound, "border border-line text-muted"],
    ["/documents", "Documents", "CV, transcripts, certificates", FolderOpen, "border border-line text-muted"],
    ["/settings", "Settings", "Gmail, autonomy, fees", Settings, "border border-line text-muted"],
  ];
  return (
    <Menu.Root>
      <Menu.Trigger className="grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-focus" aria-label={`${initials}, account menu`}>
        <span className="app-me relative grid size-10 place-items-center rounded-full bg-ink text-[14px] font-[650] text-on-ink lg:size-11 lg:text-[15px]">
          {initials}
          {paused && <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full bg-stop ring-2 ring-surface" aria-hidden />}
        </span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={10} className="menu-pop z-50 w-[19rem] overflow-hidden rounded-xl border border-line bg-surface shadow-lift">
          <div className="relative overflow-hidden px-4 pb-4 pt-4">
            <span className="relative grid size-11 place-items-center rounded-full bg-hero-gradient text-[15px] font-semibold text-white">{initials}</span>
            <p className="relative mt-2.5 truncate font-serif text-[19px]">{name || "Your account"}</p>
            <p className="relative truncate text-xs text-muted">{email}</p>
            <div className="relative mt-2.5 flex flex-wrap gap-1.5">
              {paused ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-stop/10 px-2.5 py-1 text-[11px] font-bold text-stop">
                  <CirclePause className="size-3.5" aria-hidden /> Agents paused
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-go/10 px-2.5 py-1 text-[11px] font-bold text-go">
                  <span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden /> Agents working
                </span>
              )}
              {needsYou > 0 && <span className="rounded-full bg-signal/10 px-2.5 py-1 text-[11px] font-bold text-signal">{needsYou} need you</span>}
            </div>
          </div>
          {credits !== null && (
            <div className="border-t border-line p-1.5">
              <Menu.Item asChild>
                <Link href="/credits" className="flex min-h-11 items-center gap-3 rounded-lg px-2.5 py-2 outline-none transition-colors data-[highlighted]:bg-neutral-100 dark:data-[highlighted]:bg-neutral-800">
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${low ? "bg-signal/12 text-signal" : "border border-line text-muted"}`}>
                    <Coins className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-medium tabular">{credits === 1 ? "1 credit" : `${credits} credits`}</span>
                    <span className={`block truncate text-[11.5px] ${low ? "font-medium text-signal" : "text-muted"}`}>{low ? "Not enough to start an application" : "An application uses 10"}</span>
                  </span>
                </Link>
              </Menu.Item>
            </div>
          )}
          <div className="border-t border-line p-1.5">
            {items.map(([href, label, hint, Icon, tone]) => (
              <Menu.Item key={href} asChild>
                <Link href={href} className="flex items-center gap-3 rounded-lg px-2.5 py-2 outline-none transition-colors data-[highlighted]:bg-neutral-100 dark:data-[highlighted]:bg-neutral-800">
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${tone}`}>
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-medium">{label}</span>
                    <span className="block truncate text-[11.5px] text-muted">{hint}</span>
                  </span>
                </Link>
              </Menu.Item>
            ))}
          </div>
          <div className="border-t border-line p-1.5">
            {(
              [
                ["feedback", "Feedback and support", "Report a problem or suggest something", MessageSquareText],
                ["updates", "What's new", "Roadmap and product updates", Sparkles],
              ] as const
            ).map(([section, label, hint, Icon]) => (
              <Menu.Item key={section} onSelect={() => openFeedback(section)} className="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 outline-none transition-colors data-[highlighted]:bg-neutral-100 dark:data-[highlighted]:bg-neutral-800">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line text-muted">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-medium">{label}</span>
                  <span className="block truncate text-[11.5px] text-muted">{hint}</span>
                </span>
              </Menu.Item>
            ))}
          </div>
          <div className="border-t border-line px-3.5 py-3">
            <p className="mb-2 text-[11.5px] font-bold text-muted">Appearance</p>
            <ThemeSwitch />
          </div>
          <div className="border-t border-line p-1.5">
            {/* the menu unmounts its items when one is picked, which would cancel a form submit; sign out directly */}
            <Menu.Item
              onSelect={(e) => {
                e.preventDefault();
                fetch("/auth/signout", { method: "POST", redirect: "manual" }).finally(() => window.location.assign("/"));
              }}
              className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium text-stop outline-none data-[highlighted]:bg-stop/8"
            >
              <span className="grid size-8 place-items-center rounded-lg border border-stop/20">
                <LogOut className="size-4" aria-hidden />
              </span>
              Sign out
            </Menu.Item>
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
