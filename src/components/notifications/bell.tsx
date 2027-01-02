"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import * as Popover from "@radix-ui/react-popover";
import { Bell, LoaderCircle, X } from "lucide-react";
import { ThingPic } from "@/components/ui/soft";
import { bigOf, thingAt } from "@/lib/look-art";

export interface NoticeItem {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  action_label: string | null;
  urgent: boolean;
  created_at: string;
  read_at: string | null;
}

const open = "inline-flex min-h-10 items-center text-[16px] font-semibold underline decoration-current/30 underline-offset-4 hover:decoration-current";

function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return new Date(iso).toLocaleDateString("en-GB", { month: "short", day: "numeric" });
}

// the bell in the top bar: everything agents need you to know or do, in one list
export function NotificationBell({ initialUnread }: { initialUnread: number }) {
  const [items, setItems] = useState<NoticeItem[] | null>(null);
  const [unread, setUnread] = useState(initialUnread);
  const load = useCallback(async () => {
    const r = await fetch("/api/notifications").catch(() => null);
    if (!r?.ok) return;
    const { items } = (await r.json()) as { items: NoticeItem[] };
    setItems(items);
    setUnread(items.filter((i) => !i.read_at).length);
  }, []);
  // new notices arrive while the app is open (the shortlist finishing, a school's reply)
  useEffect(() => {
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <Popover.Root
      onOpenChange={(o) => {
        if (!o) return;
        load().then(() => {
          fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "read_all" }) }).catch(() => {});
          setUnread(0);
        });
      }}
    >
      <Popover.Trigger className="relative grid size-11 place-items-center rounded-full text-foreground outline-none transition-colors hover:bg-soft-line/45 focus-visible:ring-2 focus-visible:ring-focus data-[state=open]:bg-soft-line/45" aria-label={unread ? `Updates, ${unread} new` : "Updates"}>
        <Bell className="size-[22px]" strokeWidth={1.9} aria-hidden />
        {unread > 0 && <span aria-hidden className="app-dot absolute right-[11px] top-[9px] size-[9px] rounded-full bg-signal" />}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={10} collisionPadding={12} className="menu-pop pop z-50 flex max-h-[min(660px,var(--radix-popover-content-available-height))] w-[min(432px,calc(100vw-24px))] flex-col overflow-hidden outline-none">
          <div className="flex items-center justify-between pb-1.5 pl-6 pr-3 pt-3.5">
            <p className="font-serif text-[26px] leading-[1.1]">Updates</p>
            <Popover.Close className="grid size-11 place-items-center rounded-full transition-colors hover:bg-soft" aria-label="Close">
              <X className="size-5" aria-hidden />
            </Popover.Close>
          </div>
          {items === null ? (
            <p className="flex items-center gap-2.5 px-6 pb-7 pt-3 text-[16px] text-muted" role="status">
              <LoaderCircle className="size-5 animate-spin" aria-hidden /> Loading
            </p>
          ) : items.length === 0 ? (
            <div className="flex items-center gap-5 px-6 pb-7 pt-3">
              <p className="min-w-0 flex-1 text-[16.5px] leading-[1.4] text-muted">Nothing new. Your agents write here when something changes.</p>
              <img src={bigOf("bell")} alt="" className="h-[92px] w-auto shrink-0" />
            </div>
          ) : (
            <ul className="space-y-1 overflow-y-auto overscroll-contain px-2.5 pb-2.5">
              {items.map((n) => (
                <li key={n.id} className={`relative flex gap-3.5 rounded-[20px] p-3.5 [--quiet:var(--surface)] ${n.read_at ? "" : "bg-soft"}`}>
                  <ThingPic thing={thingAt(n.href)} size={44} />
                  <div className="min-w-0 flex-1 pt-0.5">
                    <p className="pr-8 text-[16.5px] font-semibold leading-[1.25] [overflow-wrap:anywhere]">{n.title}</p>
                    {n.body && <p className="mt-1 text-[15.5px] leading-[1.4] text-muted [overflow-wrap:anywhere]">{n.body}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                      {n.href && (
                        <Popover.Close asChild>
                          {/* an api route starts something (a google connection): a plain link, never prefetched */}
                          {n.href.startsWith("/api/") ? (
                            <a href={n.href} className={open}>
                              {n.action_label ?? "Open"}
                            </a>
                          ) : (
                            <Link href={n.href} className={open}>
                              {n.action_label ?? "Open"}
                            </Link>
                          )}
                        </Popover.Close>
                      )}
                      <span className={`text-[15px] ${n.urgent ? "font-semibold text-signal" : "text-muted"}`}>{ago(n.created_at)}</span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setItems((xs) => (xs ?? []).filter((x) => x.id !== n.id));
                      fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "dismiss", id: n.id }) }).catch(() => {});
                    }}
                    className="absolute right-1 top-1 grid size-11 place-items-center rounded-full text-muted transition-colors hover:text-foreground"
                    aria-label={`Clear: ${n.title}`}
                  >
                    <X className="size-[18px]" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
