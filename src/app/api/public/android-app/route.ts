import { NextResponse } from "next/server";
import { assetLinks } from "@/lib/app-store";
import { PACKAGE } from "@/lib/google-keys";

// that the Android app and this site belong together, so our links open in the app for people who have it: served at
// /.well-known/assetlinks.json (next.config rewrite). Google reads it when the app is installed. which addresses open is
// in the app itself (AndroidManifest.xml)
export function GET() {
  const links = assetLinks(process.env.ANDROID_CERTS, PACKAGE());
  if (!links) return new Response("not set", { status: 404 });
  return NextResponse.json(links, { headers: { "cache-control": "public, max-age=3600" } });
}
