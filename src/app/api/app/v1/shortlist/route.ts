import type { NextRequest } from "next/server";
import { shortlistView } from "@/lib/app/explore";
import { read } from "@/lib/app/http";

export const runtime = "nodejs";

// programmes and scholarships that fit, for them to say yes or no to
export const GET = (req: NextRequest) => read(req, shortlistView);
