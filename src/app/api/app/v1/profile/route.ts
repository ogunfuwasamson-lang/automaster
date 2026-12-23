import type { NextRequest } from "next/server";
import { profileView } from "@/lib/app/you";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// their profile
export const GET = (req: NextRequest) => read(req, profileView);
