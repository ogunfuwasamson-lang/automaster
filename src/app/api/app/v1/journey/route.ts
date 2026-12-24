import type { NextRequest } from "next/server";
import { journeyView } from "@/lib/app/home";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// the road from the first shortlist to the first day of class
export const GET = (req: NextRequest) => read(req, journeyView);
