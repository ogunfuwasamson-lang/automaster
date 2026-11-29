import { describe, it, expect } from "vitest";
import { deviceOf, inAppOf, isBot, referrerHost, userIdFromCookies, visitRow } from "@/lib/visits";

const TELEGRAM_ANDROID = "Mozilla/5.0 (Linux; Android 13; TECNO KI5k Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0.6045.66 Mobile Safari/537.36 Telegram-Android/10.3.2 (Tecno TECNO KI5k; Android 13; SDK 33; AVERAGE)";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

describe("counting visits", () => {
  it("knows phones, computers and app browsers", () => {
    expect(deviceOf(TELEGRAM_ANDROID)).toBe("mobile");
    expect(deviceOf(MAC)).toBe("desktop");
    expect(inAppOf(TELEGRAM_ANDROID)).toBe("telegram");
    expect(inAppOf(IPHONE)).toBeNull();
    expect(inAppOf("Mozilla/5.0 (iPhone) Instagram 300.0")).toBe("instagram");
  });

  it("skips crawlers and link previews", () => {
    expect(isBot("TelegramBot (like TwitterBot)")).toBe(true);
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot(IPHONE)).toBe(false);
  });

  it("keeps the referring site's name, not this site", () => {
    expect(referrerHost("https://t.me/effoyjobs/14851", "tryivyward.com")).toBe("telegram");
    expect(referrerHost("https://www.google.com/", "tryivyward.com")).toBe("google");
    expect(referrerHost("https://tryivyward.com/match", "tryivyward.com")).toBeNull();
    expect(referrerHost("https://tglink.io/2fdf248d58e609", "tryivyward.com")).toBe("tglink.io");
  });

  it("reads the signed-in account from the session cookie, chunked or not", () => {
    const jwt = ["x", Buffer.from(JSON.stringify({ sub: "11645d98-b238-4239-b9ec-23a266051340" })).toString("base64url"), "sig"].join(".");
    const value = "base64-" + Buffer.from(JSON.stringify({ access_token: jwt })).toString("base64");
    expect(userIdFromCookies([{ name: "sb-abc-auth-token", value }])).toBe("11645d98-b238-4239-b9ec-23a266051340");
    const half = Math.floor(value.length / 2);
    expect(userIdFromCookies([{ name: "sb-abc-auth-token.1", value: value.slice(half) }, { name: "sb-abc-auth-token.0", value: value.slice(0, half) }])).toBe("11645d98-b238-4239-b9ec-23a266051340");
    expect(userIdFromCookies([{ name: "iv_vid", value: "abc" }])).toBeNull();
  });

  it("turns a beacon into one anonymous row", () => {
    const row = visitRow({ p: "/match", r: "https://t.me/effoyjobs", utm_source: "Telegram", utm_campaign: "effoyjobs-29nov" }, { visitor: "v123456789", session: "s123456789", newSession: true, userId: null, ua: TELEGRAM_ANDROID, country: "ET", ownHost: "tryivyward.com" });
    expect(row).toMatchObject({ path: "/match", referrer: "telegram", utm_source: "telegram", utm_campaign: "effoyjobs-29nov", country: "ET", device: "mobile", in_app: "telegram", new_session: true });
    expect(visitRow({ p: "https://evil.com" }, { visitor: "v", session: "s", newSession: false, userId: null, ua: MAC, country: "XX", ownHost: "tryivyward.com" })).toBeNull();
  });
});
