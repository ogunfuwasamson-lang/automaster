import type { NextRequest } from "next/server";
import { cvsView } from "@/lib/app/you";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// a CV for each school: which are made, and what each opens with
export const GET = (req: NextRequest) => read(req, cvsView);
