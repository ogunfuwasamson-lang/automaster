import { bankOf, moneyOf, referralsOf, withdrawalsOf, type Withdrawal } from "@/lib/creators";
import { TERMS, usd } from "@/lib/creator-terms";
import { Box, Stat, StatusPill, shortDay } from "../parts";
import { BankForm, WithdrawForm } from "../ui";
import { liveCreator } from "../live";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payouts" };

// what the creator has earned, what's been paid, the bank account payouts go to, and each payout request
export default async function Payouts() {
  const { creator } = await liveCreator();
  const [money, bank, ws, refs] = await Promise.all([moneyOf(creator.id), bankOf(creator.id), withdrawalsOf(creator.id), referralsOf(creator.id, 1000)]);
  const waiting = ws.some((w) => w.status === "pending");
  // what's still in its hold, by the day it unlocks (the bonus is left out: it unlocks the same way, 14 days after the 25th student)
  const now = Date.now();
  const unlocks = new Map<string, { onboarding: number; packs: number }>();
  for (const r of refs) {
    if (r.status === "qualified" && Number(r.earn_usd) > 0 && r.release_at && new Date(r.release_at).getTime() > now) {
      const k = r.release_at.slice(0, 10);
      const u = unlocks.get(k) ?? { onboarding: 0, packs: 0 };
      u.onboarding += Number(r.earn_usd);
      unlocks.set(k, u);
    }
    if (r.pack_status === "held" && r.pack_release_at) {
      const k = r.pack_release_at.slice(0, 10);
      const u = unlocks.get(k) ?? { onboarding: 0, packs: 0 };
      u.packs += Number(r.pack_usd);
      unlocks.set(k, u);
    }
  }
  const upcoming = [...unlocks.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-serif text-[34px] leading-tight">Payouts</h1>
        <p className="mt-1 text-[14.5px] text-muted">Ask for a payout whenever you have {usd(TERMS.minWithdrawal)} or more past its {TERMS.holdDays}-day hold. The team sends it to your bank or mobile money, in your own currency at the day&apos;s rate, within {TERMS.payoutHours} hours.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Ready to withdraw" value={usd(money.available)} tone={money.available >= TERMS.minWithdrawal ? "go" : undefined} />
        <Stat label="On its way" value={usd(money.pending)} tone={money.pending ? "signal" : undefined} sub={money.pending ? `Within ${TERMS.payoutHours} hours of your request` : "Nothing waiting"} />
        <Stat label="Paid to you" value={usd(money.paid)} sub="All time" />
        <Stat label="In its hold" value={usd(money.held)} tone={money.held ? "signal" : undefined} sub={`Unlocks ${TERMS.holdDays} days after it's earned`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Box title="Request a payout">
          <WithdrawForm available={money.available} hasBank={!!bank} waiting={waiting} active={creator.status === "active"} />
          {bank ? (
            <p className="mt-3 text-[13px] text-muted">
              Goes to {bank.label}, {bank.account_name}
              {bank.currency !== "NGN" ? `, paid in ${bank.currency} at the day's rate` : ""}.
            </p>
          ) : null}
        </Box>
        <Box title="Payout details" note={bank ? `Updated ${shortDay(bank.updated_at)}.` : "Where your payouts go, in your currency."}>
          <BankForm bank={bank} />
        </Box>
      </div>

      <Box title="Payout requests">
        {ws.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[40rem] text-[14px]">
              <thead>
                <tr className="text-left text-[12px] text-muted">
                  <th className="px-5 pb-2 font-medium sm:px-6">Requested</th>
                  <th className="pb-2 text-right font-medium">Amount</th>
                  <th className="pb-2 pl-6 font-medium">To</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="px-5 pb-2 font-medium sm:px-6">Reference</th>
                </tr>
              </thead>
              <tbody>
                {ws.map((w) => (
                  <tr key={w.id} className="border-t border-line align-top">
                    <td className="whitespace-nowrap px-5 py-3 text-muted sm:px-6">{shortDay(w.requested_at)}</td>
                    <td className="py-3 text-right font-medium tabular-nums">
                      {amountOf(w)}
                      {w.amount_local != null && w.currency && w.currency !== "USD" ? <p className="text-[12px] font-normal text-muted">about {w.currency} {Number(w.amount_local).toLocaleString("en-US", { maximumFractionDigits: 0 })}</p> : null}
                    </td>
                    <td className="py-3 pl-6 text-muted">
                      {w.bank.label ?? "Bank"}
                      {w.bank.currency && w.bank.currency !== "NGN" ? ` · ${w.bank.currency}` : ""}
                    </td>
                    <td className="py-3">
                      <StatusPill status={w.status === "pending" ? "waiting" : w.status === "rejected" ? "declined" : "paid"} />
                      {w.status === "paid" && w.processed_at ? <p className="mt-1 text-[12px] text-muted">{shortDay(w.processed_at)}</p> : null}
                      {w.note ? <p className="mt-1 max-w-[16rem] text-[12px] text-muted">{w.note}</p> : null}
                    </td>
                    <td className="px-5 py-3 text-muted sm:px-6">{w.reference ?? "·"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-[14px] text-muted">No payout requests yet.</p>
        )}
      </Box>

      <Box title="When your earnings unlock" note={`Each amount waits ${TERMS.holdDays} days, so duplicate accounts and refunds can drop out first. A refunded pack takes its ${usd(TERMS.packUsd)} back.`}>
        {upcoming.length ? (
          <div className="-mx-5 overflow-x-auto sm:-mx-6">
            <table className="w-full min-w-[30rem] text-[14px]">
              <thead>
                <tr className="text-left text-[12px] text-muted">
                  <th className="px-5 pb-2 font-medium sm:px-6">Unlocks</th>
                  <th className="pb-2 text-right font-medium">Onboarding</th>
                  <th className="pb-2 text-right font-medium">First packs</th>
                  <th className="px-5 pb-2 text-right font-medium sm:px-6">Total</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {upcoming.map(([day, u]) => (
                  <tr key={day} className="border-t border-line">
                    <td className="px-5 py-3 sm:px-6">{shortDay(day)}</td>
                    <td className="py-3 text-right">{u.onboarding ? usd(u.onboarding) : "·"}</td>
                    <td className="py-3 text-right">{u.packs ? usd(u.packs) : "·"}</td>
                    <td className="px-5 py-3 text-right font-medium sm:px-6">{usd(u.onboarding + u.packs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-[14px] text-muted">Nothing is waiting in its hold right now.</p>
        )}
      </Box>
    </div>
  );
}

// payouts asked for before the pilot were in naira
const amountOf = (w: Withdrawal) => (w.amount_usd != null ? usd(Number(w.amount_usd)) : `₦${Number(w.amount_ngn).toLocaleString("en-NG")}`);
