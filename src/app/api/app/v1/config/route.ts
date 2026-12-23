import { NextResponse } from "next/server";
import { configView } from "@/lib/app/start";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// public: what a phone app needs before anyone signs in
export const GET = () => NextResponse.json(configView(), { headers: { "cache-control": "public, max-age=300" } });
