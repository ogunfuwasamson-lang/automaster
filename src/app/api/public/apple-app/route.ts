import { NextResponse } from "next/server";
import { appLinks } from "@/lib/app-store";
import { BUNDLE, TEAM } from "@/lib/apple-keys";

// which of our addresses open in the iPhone app, for people who have it: served at
// /.well-known/apple-app-site-association (next.config rewrite). Apple reads it when the app is installed
export function GET() {
  const links = appLinks(TEAM(), BUNDLE());
  if (!links) return new Response("not set", { status: 404 });
  return NextResponse.json(links, { headers: { "cache-control": "public, max-age=3600" } });
}
