import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { refuse, write } from "@/lib/app/write";
import { applyGoogle, GoogleAway, googleStoreReady } from "@/lib/google-store";
import { noteFailure } from "@/lib/caught";
import { walletState } from "@/lib/wallet";

export const runtime = "nodejs";

const Body = z.object({ purchases: z.array(z.object({ product: z.string().max(200), token: z.string().min(10).max(4000) })).min(1).max(20) });

// what they just bought with Google Play, or bought before and are restoring. each one is checked with Google itself. the
// app hands a purchase in again until we've said yes to it, so one that fails here comes back by itself
export const POST = (req: NextRequest) =>
  write(req, Body, async ({ user }, b) => {
    if (!googleStoreReady()) return refuse("Buying in the app isn't ready yet. You can buy credits on tryivyward.com.", 503, "not_ready");
    const results = [];
    for (const p of b.purchases) {
      try {
        results.push({ product: p.product, ...(await applyGoogle(p, user.id)) });
      } catch (e) {
        await noteFailure("payments", e);
        if (e instanceof GoogleAway) return refuse("Google Play isn't answering. What you bought is safe, and your credits arrive as soon as it does.", 503, "store");
        throw e;
      }
    }
    return { results, balance: (await walletState(user.id)).balance };
  });
