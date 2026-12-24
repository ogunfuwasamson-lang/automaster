import type { NextRequest } from "next/server";
import { loginsView } from "@/lib/app/you";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// saved sign-ins to schools' sites. never the passwords: /api/logins/{id} shows one, when they ask
export const GET = (req: NextRequest) => read(req, loginsView);
