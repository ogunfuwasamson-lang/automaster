// Gmail push notifications (lib/gmail-push): the pure parts, tested. Pub/Sub posts
// {message: {data, messageId, publishTime}, subscription}; data is base64 JSON {emailAddress, historyId}.

// the inbox a notification is about, or null when the body isn't one
export function parsePush(body: unknown): { email: string; historyId: string | null } | null {
  const data = (body as { message?: { data?: unknown } } | null)?.message?.data;
  if (typeof data !== "string" || data.length > 10_000) return null;
  try {
    // Node reads both base64 alphabets (standard and URL-safe)
    const msg = JSON.parse(Buffer.from(data, "base64").toString("utf8")) as { emailAddress?: unknown; historyId?: unknown };
    const email = typeof msg.emailAddress === "string" ? msg.emailAddress.trim() : "";
    if (!/^[^@\s]{1,200}@[^@\s]{1,200}$/.test(email)) return null;
    return { email, historyId: msg.historyId == null ? null : String(msg.historyId) };
  } catch {
    return null;
  }
}

// can this inbox be watched? Gmail takes a watch only on a topic in the Google project that owns the sign-in app.
// An inbox connected through Composio signed in with Composio's app (project quick-keel-416609), so Gmail answers
// "Invalid topicName" for ours, and the call goes through Composio's proxy, where a stray error could mark a working
// connection revoked (8 dec 2026). Those inboxes stay on polling; only our own Google app's connections are watched
export function watchable(a: { provider?: string | null; scopes?: string | null }): boolean {
  return a.provider !== "composio" && (a.scopes ?? "").includes("gmail.readonly");
}

// when a watch should be renewed: Google stops after 7 days and recommends renewing daily; renewing when two days or
// less are left keeps every watch alive with one call about every five days
export function needsWatch(expiresAt: string | null | undefined, now: Date): boolean {
  if (!expiresAt) return true;
  const t = Date.parse(expiresAt);
  return !Number.isFinite(t) || t - now.getTime() < 2 * 86_400_000;
}
