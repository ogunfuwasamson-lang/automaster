import Link from "next/link";
import { admin } from "@/lib/supabase/admin";
import { loadAdmin, scope } from "./data";
import { href, type Range } from "./range";
import { Box } from "./parts";
import { Pill, RUNNER_LABEL, STATUS_LABEL, UserLink, ago, date, runnerTone } from "./views";

// the header's search: people (name, email, where they are), their applications (school, programme), and the funding
// catalog's awards (name, sponsor, university). the period doesn't narrow it: it finds everything
export async function SearchView({ q, range: r, everyone }: { q: string; range: Range; everyone: boolean }) {
  const needle = q.trim().toLowerCase().slice(0, 80);
  const like = needle.replace(/[%_,()"'\\:*]/g, " ").replace(/\s+/g, " ").trim();
  const [d, awards] = await Promise.all([
    loadAdmin(),
    like.length >= 3
      ? admin()
          .from("funding_opportunities")
          .select("id, name, sponsor, institution, deadline, status, url")
          .not("source_id", "is", null)
          .or(`name.ilike.%${like}%,sponsor.ilike.%${like}%,institution.ilike.%${like}%`)
          .neq("status", "discontinued")
          .limit(20)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const { users, apps } = scope(d, everyone);
  const people = users.filter((u) => [u.email, u.name, u.location, u.citizenship, u.source].some((x) => (x ?? "").toLowerCase().includes(needle))).slice(0, 30);
  const byUser = new Map(d.users.map((u) => [u.id, u]));
  const theirApps = apps.filter((a) => [a.school, a.program, a.host].some((x) => (x ?? "").toLowerCase().includes(needle))).slice(0, 30);
  const found = (awards.data ?? []) as { id: string; name: string; sponsor: string | null; institution: string | null; deadline: string | null; status: string | null; url: string | null }[];
  const none = !people.length && !theirApps.length && !found.length;
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[13px] text-muted">Search{everyone ? " · every account" : " · real users"}</p>
        <h1 className="mt-1 font-serif text-[32px] font-medium leading-tight">&ldquo;{q.trim()}&rdquo;</h1>
        {none ? <p className="mt-2 text-muted">Nothing matches. Try part of a name, an email, a school or an award.</p> : null}
      </div>
      {people.length ? (
        <Box title="People" note={`${people.length}${people.length === 30 ? "+" : ""}`}>
          <ul className="pb-1">
            {people.map((u) => (
              <li key={u.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line/70 px-4 py-2.5 text-[13.5px]">
                <UserLink u={u} r={r} everyone={everyone} />
                <span className="text-[12.5px] text-muted">
                  {u.email} · joined {date(u.joined)} · {u.appCount} application{u.appCount === 1 ? "" : "s"}
                </span>
              </li>
            ))}
          </ul>
        </Box>
      ) : null}
      {theirApps.length ? (
        <Box title="Applications" note={`${theirApps.length}${theirApps.length === 30 ? "+" : ""}`}>
          <ul className="pb-1">
            {theirApps.map((a) => {
              const u = byUser.get(a.userId);
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-line/70 px-4 py-2.5 text-[13.5px]">
                  <span className="min-w-0">
                    <Link href={href("user", r, everyone, { id: a.userId })} className="font-medium decoration-current/30 underline-offset-4 hover:underline">
                      {a.school}
                    </Link>
                    <span className="text-muted">
                      {a.program ? ` · ${a.program}` : ""} · {u ? u.name || u.email : "deleted account"}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                    {STATUS_LABEL[a.status] ?? a.status}
                    <Pill tone={runnerTone(a.runner)}>{RUNNER_LABEL[a.runner] ?? a.runner}</Pill>
                    {ago(a.updated)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Box>
      ) : null}
      {found.length ? (
        <Box title="Funding catalog" note={`${found.length}${found.length === 20 ? "+" : ""}`} action={<Link href={href("funding", r, everyone)} className="underline decoration-current/30 underline-offset-4">Catalog</Link>}>
          <ul className="pb-1">
            {found.map((o) => (
              <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line/70 px-4 py-2.5 text-[13.5px]">
                {o.url ? (
                  <a href={o.url} target="_blank" rel="noreferrer noopener" className="font-medium decoration-current/30 underline-offset-4 hover:underline">
                    {o.name}
                  </a>
                ) : (
                  <span className="font-medium">{o.name}</span>
                )}
                <span className="text-[12.5px] text-muted">
                  {[o.institution || o.sponsor, o.status, o.deadline ? `closes ${date(o.deadline)}` : null].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </Box>
      ) : null}
    </div>
  );
}
