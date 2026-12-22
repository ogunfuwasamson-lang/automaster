import "server-only";
import { createHash } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { appUrl } from "@/lib/gmail";
import { every } from "@/lib/paging";
import { storageType } from "@/lib/readable-file";
import { copyPath, planCopies } from "@/lib/file-copy-plan";

// a second copy of every file an applicant uploads, with another company (Cloudflare R2), because Supabase's backups hold
// the list of files and not the files (docs/BACKUPS.md). Once an hour: what has no copy is sent, and copies of files that
// were deleted here are dropped. The Cloudflare worker in front of the site keeps them (deploy/cloudflare/worker.js).
const MAX_MS = 8 * 60_000; // one sweep's time; the next hour carries on
const AT_ONCE = 4;

const call = (path: string, init: RequestInit = {}) =>
  fetch(`${appUrl()}${path}`, { ...init, headers: { ...init.headers, "x-ivw-proxy": process.env.FRONT_PROXY_SECRET ?? "" }, signal: AbortSignal.timeout(60_000) });

async function answer<T>(r: Response): Promise<T> {
  // without this header the request went past the worker to the app: the worker isn't in front, or is an old version
  if (r.headers.get("x-ivw-copies") !== "1") throw new Error(`the Cloudflare worker didn't answer for file copies (${r.status})`);
  const j = (await r.json()) as T & { error?: string };
  if (!r.ok) throw new Error(`file copies: ${j.error ?? r.status}`);
  return j;
}

export async function listCopies(): Promise<string[]> {
  const out: string[] = [];
  let cursor: string | null = "";
  while (cursor !== null) {
    const page: { files: { key: string }[]; cursor: string | null } = await answer(await call(`/_copies${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`));
    out.push(...page.files.map((f) => f.key));
    cursor = page.cursor;
  }
  return out;
}

export type Sweep = { files: number; copied: number; dropped: number; left: number; failed: number; at: string };

export async function sweepFileCopies(now = new Date()): Promise<Sweep | null> {
  if (!process.env.FRONT_PROXY_SECRET) return null; // a local copy of the app has no worker in front of it
  const db = admin();
  const started = Date.now();
  // copies first, files second: a file uploaded or deleted in between is at worst looked at again next hour
  const copies = await listCopies();
  const files = await every<{ storage_path: string; mime_type: string | null }>((a, b) => db.from("documents").select("storage_path, mime_type").not("storage_path", "is", null).order("id").range(a, b));
  const plan = planCopies(files.map((f) => f.storage_path), copies);
  const mime = new Map(files.map((f) => [f.storage_path, f.mime_type]));

  let copied = 0;
  const failed: string[] = [];
  const queue = [...plan.send];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (queue.length && Date.now() - started < MAX_MS) {
        const path = queue.shift()!;
        try {
          const { data, error } = await db.storage.from("documents").download(path);
          if (error || !data) throw new Error(error?.message ?? "no file");
          const bytes = Buffer.from(await data.arrayBuffer());
          await answer(await call(copyPath(path), { method: "PUT", body: bytes, headers: { "x-sha256": createHash("sha256").update(bytes).digest("hex"), "content-type": storageType(path, mime.get(path) ?? "") } }));
          copied++;
        } catch (e) {
          failed.push(e instanceof Error ? e.message : String(e));
        }
      }
    }),
  );

  let dropped = 0;
  for (let i = 0; i < plan.drop.length; i += 100) {
    const r = await answer<{ dropped: number }>(await call("/_copies", { method: "DELETE", body: JSON.stringify({ keys: plan.drop.slice(i, i + 100) }) }));
    dropped += r.dropped;
  }

  const done: Sweep = { files: files.length, copied, dropped, left: queue.length, failed: failed.length, at: now.toISOString() };
  await db.from("billing_settings").upsert({ key: "file-copies", value: JSON.stringify(done) }, { onConflict: "key" });
  // no names or paths in an error: they hold applicants' own words
  if (plan.held) throw new Error(`${plan.held} copies have no file any more: too many to drop without a person looking first (docs/BACKUPS.md)`);
  if (failed.length) throw new Error(`${failed.length} of ${plan.send.length} files weren't copied; the last said: ${failed.at(-1)}`);
  return done;
}
