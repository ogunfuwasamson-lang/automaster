import type { NextRequest } from "next/server";
import * as z from "zod/v4";
import { refuse, write } from "@/lib/app/write";
import { applyPurchase, type Transaction } from "@/lib/apple-store";
import { BadSignature, openStoreNote } from "@/lib/apple-keys";
import { walletState } from "@/lib/wallet";

export const runtime = "nodejs";

const Body = z.object({ transactions: z.array(z.string().max(20_000)).min(1).max(20) });

// what they just bought, or bought before and are restoring: each one signed by Apple. the app finishes a purchase with
// the App Store only once we've said yes to it, so one that fails here comes back by itself
export const POST = (req: NextRequest) =>
  write(req, Body, async ({ user }, b) => {
    const results = [];
    for (const jws of b.transactions) {
      try {
        const t = openStoreNote<Transaction>(jws);
        const r = await applyPurchase(t, user.id);
        results.push({ id: t.transactionId, ...r });
      } catch (e) {
        if (!(e instanceof BadSignature)) throw e;
        return refuse("We couldn't check that purchase with Apple. Try again in a minute.", 400, "signature");
      }
    }
    return { results, balance: (await walletState(user.id)).balance };
  });
