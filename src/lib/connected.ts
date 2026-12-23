import "server-only";
import { after } from "next/server";
import { datesCount, syncCalendar } from "@/lib/calendar-sync";
import { releaseHeld } from "@/lib/credit";
import { logEvent } from "@/lib/events";
import { watchMailbox } from "@/lib/gmail-push";
import { resolve } from "@/lib/notify";
import { enqueue } from "@/lib/queue";
import { resumeAfterMailConnected } from "@/lib/requeue";

// what follows once an applicant's Gmail or Google Calendar is connected. the website's callbacks and the phone apps
// (lib/app/connect) both end here

export async function mailConnected(userId: string, email: string): Promise<void> {
  await resolve(userId, "setup:gmail").catch(() => {});
  await resolve(userId, "connect-gmail").catch(() => {}); // the same ask under its old name
  await logEvent({ userId, actor: "user", action: "mail.connected", channel: "email", context: { email } });
  await resumeAfterMailConnected(userId).catch(() => 0);
  // admissions they told us about: the school's email can back them now
  await (await import("@/lib/admission-state")).recheckAdmissions(userId).catch(() => 0);
  await releaseHeld(userId).catch(() => {}); // a serious account now: work held for starters goes
  await enqueue({ userId, agent: "system", task: "inbox", idempotencyKey: `inbox:${userId}:connect:${Date.now()}` });
  // new mail is pushed to Ivyward from now on, when Gmail push is set up (lib/gmail-push)
  await watchMailbox(userId).catch(() => false);
}

// how many of their dates are on the way to the calendar
export async function calendarConnected(userId: string, calendar: string | null): Promise<number> {
  await logEvent({ userId, actor: "user", action: "calendar.connected", context: { calendar } });
  await resolve(userId, /^calendar:(connect|reconnect)$/).catch(() => {});
  const n = await datesCount(userId).catch(() => 0);
  // adding the dates takes a few seconds per event: do it after they're back on the page
  after(() => syncCalendar(userId).then(() => undefined, (e) => console.error("calendar first sync failed", e)));
  return n;
}
