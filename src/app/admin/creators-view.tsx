import { admin } from "@/lib/supabase/admin";
import { TERMS, dayKey, usd } from "@/lib/creator-terms";
import { linkUrl, type Creator } from "@/lib/creators";
import { Empty, Kpis, Panel, Pill, Stat, Table } from "./views";
import { CreatorStatus, DeleteCreator, PackRefund, PayoutActions, PostReview, ReferralToggle } from "./creator-actions";
import type { Range } from "./range";

// the operator's view of the creator partnership (lib/creators): payouts to send (due within 24 hours), applications
// to review, every creator's numbers for the period, their videos, and the latest sign-ups to check for fraud

const td = "px-4 py-3 align-top";
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lagos" });
const hoursLeft = (iso: string) => Math.round((Date.parse(iso) + TERMS.payoutHours * 3600_000 - Date.now()) / 3600_000);

type Bal = { onboarded: number; packs: number; held_usd: number; released_usd: number; payable_usd: number };
type W = { id: string; creator_id: string; amount_ngn: number; amount_usd: number | null; currency: string | null; amount_local: number | null; status: string; bank: unknown; reference: string | null; note: string | null; requested_at: string; processed_at: string | null };
// payouts asked for before the pilot were in naira
const amount = (w: W) => (w.amount_usd != null ? usd(Number(w.amount_usd)) : `₦${Number(w.amount_ngn).toLocaleString("en-NG")}`);

type Over = { creator_id: string; visits_since: number; signups_since: number; qualified_since: number; signups_all: number; qualified_all: number; paid: number; pending: number; posts_since: number; last_post: string | null };
type Ref = { id: string; creator_id: string; user_id: string | null; created_at: string; status: string; reason: string | null; qualified_at: string | null; earn_usd: number; pack_usd: number; pack_status: string; link_id: string | null; has_cv: boolean; has_profile: boolean; email: string | null };

export async function CreatorsView({ range: r }: { range: Range }) {
  const db = admin();
  const since = r.allTime ? "2000-01-01" : dayKey(r.from);
  await db.rpc("creator_qualify_v2", { cid: null, uid: null });
  const [{ data: cs }, { data: over }, { data: allWs }, { data: ws }, { data: posts }, { data: links }] = await Promise.all([
    db.from("creators").select("id, user_id, name, phone, handles, audience, followers, status, rate_ngn, note, created_at, approved_at").order("created_at", { ascending: false }),
    db.rpc("creator_overview", { since }),
    db.from("creator_withdrawals").select("creator_id, amount_usd, status").in("status", ["pending", "paid"]),
    db.from("creator_withdrawals").select("id, creator_id, amount_ngn, amount_usd, currency, amount_local, status, bank, reference, note, requested_at, processed_at").order("requested_at", { ascending: false }).limit(60),
    db.from("creator_posts").select("id, creator_id, url, platform, title, posted_on, status, note").order("created_at", { ascending: false }).limit(60),
    db.from("creator_links").select("creator_id, code").order("created_at", { ascending: true }),
  ]);
  const creators = (cs ?? []) as Creator[];
  const byId = new Map(creators.map((c) => [c.id, c]));
  const o = new Map(((over ?? []) as Over[]).map((x) => [x.creator_id, x]));
  const emails = new Map(
    await Promise.all(
      creators.slice(0, 200).map(async (c) => {
        try {
          const { data } = await db.auth.admin.getUserById(c.user_id);
          return [c.id, data?.user?.email ?? ""] as const;
        } catch {
          return [c.id, ""] as const;
        }
      }),
    ),
  );
  // each creator's pilot balance in dollars (creator_balance_usd), and what they've had paid or asked for
  const bal = new Map<string, Bal>(
    await Promise.all(
      creators
        .filter((c) => c.status === "active" || c.status === "paused")
        .map(async (c) => {
          const { data } = await db.rpc("creator_balance_usd", { cid: c.id });
          const b = ((data ?? []) as Bal[])[0];
          return [c.id, { onboarded: Number(b?.onboarded ?? 0), packs: Number(b?.packs ?? 0), held_usd: Number(b?.held_usd ?? 0), released_usd: Number(b?.released_usd ?? 0), payable_usd: Number(b?.payable_usd ?? 0) }] as const;
        }),
    ),
  );
  const usdOf = (id: string, status: string) => (allWs ?? []).filter((w) => w.creator_id === id && w.status === status).reduce((a, w) => a + Number(w.amount_usd ?? 0), 0);
  const firstLink = new Map<string, string>();
  for (const l of links ?? []) if (!firstLink.has(l.creator_id as string)) firstLink.set(l.creator_id as string, l.code as string);
  const { data: refs } = await db.rpc("creator_referral_list_usd", { cid: null, lim: 150, reveal: true });

  const pendingWs = ((ws ?? []) as W[]).filter((w) => w.status === "pending");
  const doneWs = ((ws ?? []) as W[]).filter((w) => w.status !== "pending").slice(0, 20);
  const apps = creators.filter((c) => c.status === "pending");
  const live = creators.filter((c) => c.status === "active" || c.status === "paused");
  const sum = (f: (x: Over) => number) => live.reduce((a, c) => a + (o.get(c.id) ? f(o.get(c.id)!) : 0), 0);
  const owed = live.reduce((a, c) => a + (bal.get(c.id)?.payable_usd ?? 0), 0);
  const held = live.reduce((a, c) => a + (bal.get(c.id)?.held_usd ?? 0), 0);
  const paidAll = live.reduce((a, c) => a + usdOf(c.id, "paid"), 0);
  const name = (id: string) => byId.get(id)?.name ?? "A creator";

  return (
    <div className="space-y-4">
      <Kpis>
        <Stat label="Active creators" value={String(creators.filter((c) => c.status === "active").length)} sub={`${apps.length} waiting for review`} tone={apps.length ? "signal" : undefined} />
        <Stat label={`Visits, ${r.label}`} value={sum((x) => x.visits_since).toLocaleString()} sub="One per person per link per day" />
        <Stat label={`Sign-ups, ${r.label}`} value={sum((x) => x.signups_since).toLocaleString()} />
        <Stat label={`Qualified, ${r.label}`} value={sum((x) => x.qualified_since).toLocaleString()} tone="go" sub={`${usd(TERMS.onboardUsd)} each, up to ${usd(TERMS.onboardCapUsd)} per creator`} />
        <Stat label="Payouts to send" value={usd(pendingWs.reduce((a, w) => a + Number(w.amount_usd ?? 0), 0))} tone={pendingWs.length ? "signal" : undefined} sub={`${pendingWs.length} request${pendingWs.length === 1 ? "" : "s"}, due within ${TERMS.payoutHours} h`} />
        <Stat label="Owed, not yet requested" value={usd(owed)} sub={`${usd(held)} more still in its hold. Paid so far: ${usd(paidAll)}`} />
      </Kpis>

      <Panel title={`Payouts to send (${pendingWs.length})`} note={`Amounts are in US dollars, with an estimate in the creator's currency from the pack prices. Check the day's rate, send that, and put what you sent in the reference. Due ${TERMS.payoutHours} hours after the request.`}>
        <Table head={["Creator", "Amount", "Requested", "Bank", "Their numbers", "Send"]} min="62rem">
          {pendingWs.length ? (
            pendingWs.map((w) => {
              const b = (w.bank ?? {}) as { currency?: string; method?: string; account_name?: string; label?: string };
              const x = o.get(w.creator_id as string);
              const h = hoursLeft(w.requested_at as string);
              return (
                <tr key={w.id as string}>
                  <td className={td}>
                    <p className="font-medium">{name(w.creator_id as string)}</p>
                    <p className="text-[12px] text-muted">{emails.get(w.creator_id as string)}</p>
                  </td>
                  <td className={`${td} font-serif text-[18px] tabular-nums`}>
                    {amount(w)}
                    {w.amount_local != null && w.currency && w.currency !== "USD" ? <p className="font-sans text-[12px] text-muted">about {w.currency} {Number(w.amount_local).toLocaleString("en-US", { maximumFractionDigits: 0 })}</p> : null}
                  </td>
                  <td className={td}>
                    <p>{when(w.requested_at as string)}</p>
                    <Pill tone={h < 0 ? "stop" : h < 6 ? "signal" : undefined}>{h < 0 ? `${-h} h overdue` : `${h} h left`}</Pill>
                  </td>
                  <td className={td}>
                    <p>{b.label}</p>
                    <p className="text-[12px] text-muted">
                      {b.account_name} · <span className={b.currency && b.currency !== "NGN" ? "font-semibold text-signal" : ""}>{b.currency ?? "NGN"}</span>
                      {b.method === "mobile_money" ? " mobile money" : b.method === "swift" ? " international transfer" : ""}
                    </p>
                  </td>
                  <td className={`${td} text-[12.5px] text-muted`}>
                    {x ? `${x.qualified_all} qualified of ${x.signups_all} sign-ups. Paid before: ${usd(usdOf(w.creator_id, "paid"))}.` : ""}
                  </td>
                  <td className={td}>
                    <PayoutActions id={w.id as string} />
                  </td>
                </tr>
              );
            })
          ) : (
            <Empty cols={6}>No payouts waiting.</Empty>
          )}
        </Table>
      </Panel>

      {apps.length ? (
        <Panel title={`Applications (${apps.length})`} note="Approving emails them and lets them make their link.">
          <Table head={["Applied", "Creator", "Where they post", "Followers", "Their content", ""]} min="62rem">
            {apps.map((c) => (
              <tr key={c.id}>
                <td className={`${td} whitespace-nowrap text-muted`}>{when(c.created_at)}</td>
                <td className={td}>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-[12px] text-muted">{emails.get(c.id)}</p>
                  <p className="text-[12px] text-muted">{c.phone}</p>
                </td>
                <td className={`${td} text-[12.5px]`}>
                  {Object.entries(c.handles).map(([k, v]) => (
                    <p key={k}>
                      <span className="text-muted">{k}:</span> {v}
                    </p>
                  ))}
                </td>
                <td className={td}>{c.followers}</td>
                <td className={`${td} max-w-[22rem] text-[12.5px]`}>{c.audience}</td>
                <td className={td}>
                  <div className="space-y-1.5">
                    <CreatorStatus id={c.id} status={c.status} />
                    <DeleteCreator id={c.id} name={c.name} />
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        </Panel>
      ) : null}

      <Panel title={`Creators (${live.length})`} note={`Visits, sign-ups and qualified sign-ups in ${r.label}; money all time, in dollars. Pay waits ${TERMS.holdDays} days before it can be withdrawn.`} scroll="lg">
        <Table head={["Creator", "Status", "Visits", "Sign-ups", "Qualified", "Onboarded, packs", "Earned", "Paid", "Owed", "Videos", ""]} min="78rem">
          {live.length ? (
            live.map((c) => {
              const x = o.get(c.id);
              const bl = bal.get(c.id);
              const code = firstLink.get(c.id);
              return (
                <tr key={c.id}>
                  <td className={td}>
                    <p className="font-medium">{c.name}</p>
                    <p className="text-[12px] text-muted">{emails.get(c.id)}</p>
                    {code ? (
                      <a href={linkUrl(code)} className="text-[12px] text-muted underline decoration-current/30 underline-offset-2" target="_blank" rel="noopener">
                        /c/{code}
                      </a>
                    ) : (
                      <p className="text-[12px] text-muted">No link yet</p>
                    )}
                  </td>
                  <td className={td}>
                    <Pill tone={c.status === "active" ? "go" : "signal"}>{c.status === "active" ? "Active" : "Paused"}</Pill>
                    {c.note ? <p className="mt-1 max-w-[10rem] text-[12px] text-muted">{c.note}</p> : null}
                  </td>
                  <td className={`${td} tabular-nums`}>{(x?.visits_since ?? 0).toLocaleString()}</td>
                  <td className={`${td} tabular-nums`}>{(x?.signups_since ?? 0).toLocaleString()}</td>
                  <td className={`${td} tabular-nums`}>{(x?.qualified_since ?? 0).toLocaleString()}</td>
                  <td className={`${td} tabular-nums`}>
                    {(bl?.onboarded ?? 0).toLocaleString()}, {(bl?.packs ?? 0).toLocaleString()}
                    <p className="text-[12px] text-muted">{(bl?.onboarded ?? 0) >= TERMS.bonusAt ? "bonus earned" : `${TERMS.bonusAt - (bl?.onboarded ?? 0)} to the bonus`}</p>
                  </td>
                  <td className={`${td} tabular-nums`}>
                    {usd((bl?.held_usd ?? 0) + (bl?.released_usd ?? 0))}
                    {bl?.held_usd ? <p className="text-[12px] text-muted">{usd(bl.held_usd)} held</p> : null}
                  </td>
                  <td className={`${td} tabular-nums`}>{usd(usdOf(c.id, "paid"))}</td>
                  <td className={`${td} tabular-nums`}>{usd(bl?.payable_usd ?? 0)}</td>
                  <td className={`${td} tabular-nums`}>
                    {x?.posts_since ?? 0}
                    <p className="text-[12px] text-muted">{x?.last_post ? `last ${x.last_post}` : "none yet"}</p>
                  </td>
                  <td className={td}>
                    <div className="space-y-1.5">
                    <CreatorStatus id={c.id} status={c.status} />
                    <DeleteCreator id={c.id} name={c.name} />
                  </div>
                  </td>
                </tr>
              );
            })
          ) : (
            <Empty cols={11}>No approved creators yet. Applications come in at tryivyward.com/creator.</Empty>
          )}
        </Table>
      </Panel>

      <Panel title="Refunded first packs" note={`When a student's first pack is refunded, enter its payment reference: the creator's ${usd(TERMS.packUsd)} for it is taken back, from their hold or their balance.`}>
        <PackRefund />
      </Panel>

      <div className="grid gap-4 2xl:grid-cols-2">
        <Panel title="Videos" note="Newest first. Needs changes sends them your note." scroll="lg">
          <Table head={["Posted", "Creator", "Video", "Review"]} min="40rem">
            {(posts ?? []).length ? (
              (posts ?? []).map((p) => (
                <tr key={p.id as string}>
                  <td className={`${td} whitespace-nowrap text-muted`}>{p.posted_on as string}</td>
                  <td className={td}>{name(p.creator_id as string)}</td>
                  <td className={`${td} max-w-[16rem]`}>
                    <a href={p.url as string} target="_blank" rel="noopener noreferrer" className="block truncate font-medium hover:underline">
                      {(p.title as string | null) ?? `${p.platform} video`}
                    </a>
                    <p className="text-[12px] text-muted">{p.platform as string}</p>
                  </td>
                  <td className={td}>
                    <Pill tone={p.status === "approved" ? "go" : p.status === "rejected" ? "signal" : undefined}>{p.status === "approved" ? "Approved" : p.status === "rejected" ? "Needs changes" : "To review"}</Pill>
                    <div className="mt-1.5">
                      <PostReview id={p.id as string} status={p.status as string} />
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <Empty cols={4}>No videos added yet.</Empty>
            )}
          </Table>
        </Panel>

        <Panel title="Latest sign-ups through creator links" note="Check for fake or repeat accounts before paying. Don't count takes one out of the creator's numbers." scroll="lg">
          <Table head={["Joined", "Creator", "Account", "Steps", "Status", ""]} min="46rem">
            {((refs ?? []) as Ref[]).length ? (
              ((refs ?? []) as Ref[]).map((x) => (
                <tr key={x.id}>
                  <td className={`${td} whitespace-nowrap text-muted`}>{when(x.created_at)}</td>
                  <td className={td}>{name(x.creator_id)}</td>
                  <td className={`${td} max-w-[12rem] truncate`}>{x.email ?? "Deleted account"}</td>
                  <td className={`${td} text-[12px] text-muted`}>
                    {x.has_cv ? "CV" : "no CV"} · {x.has_profile ? "onboarded" : "not onboarded"}
                    {x.pack_status !== "none" ? ` · pack ${x.pack_status}` : ""}
                  </td>
                  <td className={td}>
                    <Pill tone={x.status === "qualified" ? "go" : x.status === "pending" ? undefined : "signal"}>{x.status}</Pill>
                    {x.reason ? <p className="mt-1 max-w-[10rem] text-[12px] text-muted">{x.reason}</p> : null}
                  </td>
                  <td className={td}>
                    <ReferralToggle id={x.id} status={x.status} />
                  </td>
                </tr>
              ))
            ) : (
              <Empty cols={6}>No sign-ups through creator links yet.</Empty>
            )}
          </Table>
        </Panel>
      </div>

      {doneWs.length ? (
        <Panel title="Payouts sent and rejected" note="The latest 20." scroll="md">
          <Table head={["Processed", "Creator", "Amount", "Outcome", "Reference or reason"]} min="44rem">
            {doneWs.map((w) => (
              <tr key={w.id as string}>
                <td className={`${td} whitespace-nowrap text-muted`}>{w.processed_at ? when(w.processed_at as string) : "·"}</td>
                <td className={td}>{name(w.creator_id as string)}</td>
                <td className={`${td} tabular-nums`}>{amount(w)}</td>
                <td className={td}>
                  <Pill tone={w.status === "paid" ? "go" : "stop"}>{w.status === "paid" ? "Paid" : "Rejected"}</Pill>
                </td>
                <td className={`${td} text-muted`}>{(w.reference as string | null) ?? (w.note as string | null) ?? "·"}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      ) : null}

      {creators.some((c) => c.status === "rejected") ? (
        <Panel title="Turned down" scroll="sm">
          <Table head={["Applied", "Creator", "Note", ""]} min="36rem">
            {creators
              .filter((c) => c.status === "rejected")
              .map((c) => (
                <tr key={c.id}>
                  <td className={`${td} text-muted`}>{when(c.created_at)}</td>
                  <td className={td}>
                    {c.name} <span className="text-[12px] text-muted">{emails.get(c.id)}</span>
                  </td>
                  <td className={`${td} text-muted`}>{c.note ?? "·"}</td>
                  <td className={td}>
                    <div className="space-y-1.5">
                    <CreatorStatus id={c.id} status={c.status} />
                    <DeleteCreator id={c.id} name={c.name} />
                  </div>
                  </td>
                </tr>
              ))}
          </Table>
        </Panel>
      ) : null}
    </div>
  );
}
