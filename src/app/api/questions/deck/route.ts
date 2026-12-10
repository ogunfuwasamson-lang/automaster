import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/server";
import { cardDeck } from "@/lib/cards";
import { DECK_MAX } from "@/lib/card-deck";

export const runtime = "nodejs";

const CARD_ID = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|d:[a-z0-9_]{2,40}|s:[a-z]{3,20})$/i;

// setup's last screen: a set of up to ten cards (lib/cards cardDeck). answers go to api/questions like any card.
// exclude: the cards of earlier sets this visit, answered or skipped, so the next set is all new (a skip isn't saved)
export async function GET(req: NextRequest) {
  const auth = await requireUser();
  if (!auth) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const asked = Number(req.nextUrl.searchParams.get("limit") ?? DECK_MAX);
  const limit = Number.isFinite(asked) ? Math.min(Math.max(Math.floor(asked), 1), DECK_MAX) : DECK_MAX;
  const exclude = new Set(
    (req.nextUrl.searchParams.get("exclude") ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter((x) => CARD_ID.test(x))
      .slice(0, 100),
  );
  return NextResponse.json(await cardDeck(auth.user.id, limit, exclude), { headers: { "cache-control": "no-store" } });
}
