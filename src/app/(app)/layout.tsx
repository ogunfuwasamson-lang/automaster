import Link from "next/link";
import { redirect } from "next/navigation";
import { CirclePause } from "lucide-react";
import { requireUser } from "@/lib/supabase/server";
import { loadProfile } from "@/lib/profile";
import { Wordmark } from "@/components/wordmark";
import { Suspense } from "react";
import { AskButton, TopNav, TabBar, UserMenu } from "./nav";
import { Shell } from "./shell";
import { ChatDock } from "@/components/chat/chat-dock";
import { PageInk } from "@/components/landing/page-ink";
import { NotificationBell } from "@/components/notifications/bell";
import { UserJot } from "@/components/support/userjot";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { admin } from "@/lib/supabase/admin";
import { balance } from "@/lib/wallet";
import { turnsNow } from "@/lib/app/home";
import { CREDITS } from "@/lib/credit-prices";

// the signed-in app is private: keep it out of search results
export const metadata = { robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const auth = await requireUser();
  if (!auth) redirect("/login");
  const { sb, user } = auth;
  const head = await headers();
  // where they are decides how they pay: recorded once, from the first signed-in visit (Vercel's country header)
  const country = head.get("x-vercel-ip-country");
  // what every page's header shows, all at once: none of these waits on another (review G2: they used to run one
  // after another, four or five extra round trips on every page)
  const [needsYou, { data: cords }, { data: prof }, { count: admits }, unreadQ, noticeQ, credits, bc] = await Promise.all([
    // what Home lists as theirs to do, so the number beside it is the same on every page (read once: lib/app/home)
    turnsNow(auth).then((t) => t.count).catch(() => 0),
    sb.from("ripcords").select("id").eq("active", true).eq("scope_kind", "all").limit(1),
    sb.from("profiles").select("profile").single(),
    // "Your move" in the nav, once a school has admitted them
    sb.from("applications").select("id", { count: "exact", head: true }).in("status", ["admitted", "accepted"]),
    sb.from("messages").select("id", { count: "exact", head: true }).eq("direction", "in").is("read_at", null),
    // notifications arrive with their migration; before it, the bell just shows none
    sb.from("notifications").select("id", { count: "exact", head: true }).is("resolved_at", null).is("read_at", null),
    // the credit balance beside the bell (lib/wallet); it opens the credits page
    balance(user.id).catch(() => null),
    country ? admin().from("profiles").select("billing_country").eq("id", user.id).maybeSingle() : Promise.resolve(null),
  ]);
  const hasMove = (admits ?? 0) > 0;
  const unread = unreadQ.error ? 0 : (unreadQ.count ?? 0);
  const notices = noticeQ.error ? 0 : (noticeQ.count ?? 0);
  const paused = !!cords?.length;
  const low = credits !== null && credits < CREDITS.application;
  if (country && bc && !bc.error && bc.data && !bc.data.billing_country) await admin().from("profiles").update({ billing_country: country.toUpperCase() }).eq("id", user.id);
  const name = loadProfile(prof?.profile).identity.full_name ?? "";
  const [firstName, ...rest] = name.split(/\s+/).filter(Boolean);
  // signed with the UserJot project secret so feedback is tied to this account without a second sign-in
  const ujSecret = process.env.USERJOT_SECRET;
  const ujSignature = ujSecret ? createHmac("sha256", ujSecret).update(user.id).digest("hex") : null;

  return (
    <Shell
      ink={<PageInk />}
      header={
        <>
          <Wordmark href="/dashboard" />
          <TopNav needsYou={needsYou} unread={unread} hasMove={hasMove} />
          <div className="app-tools ml-auto flex items-center gap-1">
            {paused ? (
              <Link href="/dashboard" className="app-paused mr-1 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-stop/10 px-3 text-[13px] font-semibold text-stop">
                <CirclePause className="size-4" aria-hidden />
                Paused
              </Link>
            ) : null}
            <AskButton />
            <NotificationBell initialUnread={notices} />
            <UserMenu name={name} email={user.email ?? ""} paused={paused} needsYou={needsYou} credits={credits} low={low} />
          </div>
        </>
      }
      after={
        <>
          <TabBar needsYou={needsYou} unread={unread} hasMove={hasMove} />
          <UserJot user={{ id: user.id, email: user.email ?? "", firstName, lastName: rest.join(" ") || undefined, signature: ujSignature }} />
          <Suspense>
            <ChatDock />
          </Suspense>
        </>
      }
    >
      {children}
    </Shell>
  );
}
