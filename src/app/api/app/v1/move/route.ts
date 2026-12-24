import type { NextRequest } from "next/server";
import { moveView } from "@/lib/app/move";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// offers side by side, then the move: money, visa, travel, the new city
export const GET = (req: NextRequest) => read(req, moveView);
