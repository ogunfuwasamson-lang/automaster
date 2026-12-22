// put applicants' files back from their second copy (docs/BACKUPS.md, "If files are lost"). It only adds files that are
// missing from Supabase and never writes over one. Before it can read the copies, set RESTORE_UNTIL on the Cloudflare
// worker to a date a day or two ahead, and remove it afterwards.
//   NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… FRONT_PROXY_SECRET=… node scripts/restore-files.mjs [--for-real]
// without --for-real it only counts
import { createClient } from "@supabase/supabase-js";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, FRONT_PROXY_SECRET: secret, SITE = "https://tryivyward.com" } = process.env;
if (!url || !key || !secret) throw new Error("set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and FRONT_PROXY_SECRET");
const real = process.argv.includes("--for-real");
const db = createClient(url, key, { auth: { persistSession: false } });
const bucket = db.storage.from("documents");

const files = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await db.from("documents").select("storage_path").not("storage_path", "is", null).order("id").range(from, from + 999);
  if (error) throw new Error(error.message);
  files.push(...data.map((d) => d.storage_path));
  if (data.length < 1000) break;
}
let there = 0;
let back = 0;
const lost = [];
for (const path of files) {
  const at = path.lastIndexOf("/");
  const { data } = await bucket.list(path.slice(0, at), { limit: 100 });
  if (data?.some((o) => o.name === path.slice(at + 1))) {
    there++;
    continue;
  }
  if (!real) {
    lost.push(path);
    continue;
  }
  const r = await fetch(`${SITE}/_copies/${path.split("/").map(encodeURIComponent).join("/")}`, { headers: { "x-ivw-proxy": secret } });
  if (!r.ok || r.headers.get("x-ivw-copies") !== "1") {
    lost.push(path);
    continue;
  }
  const { error } = await bucket.upload(path, Buffer.from(await r.arrayBuffer()), { contentType: r.headers.get("content-type") ?? "application/octet-stream", upsert: false });
  if (error) lost.push(path);
  else back++;
}
console.log(`${files.length} files on record: ${there} are there, ${back} put back, ${lost.length} ${real ? "couldn't be" : "missing"}`);
