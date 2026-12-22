import "server-only";
import { createHash, createHmac } from "node:crypto";
import { unsubscribeHeaders } from "@/lib/unsubscribe";

// Amazon SES (API v2, SendEmail), signed with AWS Signature Version 4 by hand so no AWS SDK is needed.
// Env: AWS_SES_REGION (e.g. eu-west-1), AWS_SES_ACCESS_KEY_ID, AWS_SES_SECRET_ACCESS_KEY (an IAM user allowed
// ses:SendEmail only).

export const sesReady = () => !!(process.env.AWS_SES_REGION && process.env.AWS_SES_ACCESS_KEY_ID && process.env.AWS_SES_SECRET_ACCESS_KEY);

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const hmac = (key: Buffer | string, s: string) => createHmac("sha256", key).update(s, "utf8").digest();

// the Authorization header for one request (exported for tests)
export function sigV4(a: { method: string; host: string; path: string; body: string; region: string; service: string; keyId: string; secret: string; now: Date; contentType: string }) {
  const amzDate = a.now.toISOString().replace(/[:-]|\.\d{3}/g, ""); // 20261129T140000Z
  const day = amzDate.slice(0, 8);
  const signedHeaders = "content-type;host;x-amz-date";
  const canonical = [a.method, a.path, "", `content-type:${a.contentType}\nhost:${a.host}\nx-amz-date:${amzDate}\n`, signedHeaders, sha256(a.body)].join("\n");
  const scope = `${day}/${a.region}/${a.service}/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonical)].join("\n");
  const kDate = hmac(`AWS4${a.secret}`, day);
  const kSigning = hmac(hmac(hmac(kDate, a.region), a.service), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(toSign, "utf8").digest("hex");
  return { amzDate, authorization: `AWS4-HMAC-SHA256 Credential=${a.keyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}` };
}

export async function sesSend(m: { from: string; to: string; subject: string; text: string; html?: string; replyTo?: string; unsubscribeUrl?: string; tag?: string }): Promise<{ status: number; id?: string; message?: string }> {
  const region = process.env.AWS_SES_REGION!;
  const host = `email.${region}.amazonaws.com`;
  const path = "/v2/email/outbound-emails";
  const body = JSON.stringify({
    FromEmailAddress: m.from,
    Destination: { ToAddresses: [m.to] },
    ...(m.replyTo ? { ReplyToAddresses: [m.replyTo] } : {}),
    Content: {
      Simple: {
        Subject: { Data: m.subject, Charset: "UTF-8" },
        Body: { Text: { Data: m.text, Charset: "UTF-8" }, ...(m.html ? { Html: { Data: m.html, Charset: "UTF-8" } } : {}) },
        ...(m.unsubscribeUrl ? { Headers: Object.entries(unsubscribeHeaders(m.unsubscribeUrl)).map(([Name, Value]) => ({ Name, Value })) } : {}),
      },
    },
    ...(m.tag ? { EmailTags: [{ Name: "kind", Value: m.tag.replace(/[^A-Za-z0-9_-]/g, "_") }] } : {}),
  });
  const contentType = "application/json";
  const { amzDate, authorization } = sigV4({
    method: "POST", host, path, body, region, service: "ses", contentType, now: new Date(),
    keyId: process.env.AWS_SES_ACCESS_KEY_ID!, secret: process.env.AWS_SES_SECRET_ACCESS_KEY!,
  });
  const res = await fetch(`https://${host}${path}`, {
    method: "POST",
    headers: { "content-type": contentType, "x-amz-date": amzDate, authorization },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as { MessageId?: string; message?: string; Message?: string };
  return { status: res.status, id: json.MessageId, message: json.message ?? json.Message };
}
