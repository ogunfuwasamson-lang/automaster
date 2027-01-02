// runs the real migration against a throwaway postgres and checks the invariants
// that protect the user: RLS isolation, the submit floor, append-only events, job claiming.
// needs TEST_DATABASE_URL (superuser). skipped otherwise.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { Client } from "pg";
import { APP_STATUSES, TRANSITIONS } from "@/lib/app-state";

const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

const ALICE = "00000000-0000-0000-0000-00000000000a";
const BOB = "00000000-0000-0000-0000-00000000000b";

d("database invariants", () => {
  let db: Client;

  async function as<T>(uid: string, fn: () => Promise<T>): Promise<T> {
    await db.query("begin");
    await db.query("set local role authenticated");
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    try {
      return await fn();
    } finally {
      await db.query("rollback");
    }
  }

  beforeAll(async () => {
    db = new Client({ connectionString: url });
    await db.connect();
    await db.query("drop schema if exists public cascade; create schema public; drop schema if exists auth cascade;");
    await db.query(readFileSync("supabase/test/shim.sql", "utf8"));
    for (const f of readdirSync("supabase/migrations").filter((x) => x.endsWith(".sql") && !x.includes("storage")).sort()) {
      await db.query(readFileSync(`supabase/migrations/${f}`, "utf8"));
    }
    await db.query("grant usage on schema public to authenticated; grant select, insert, update, delete on all tables in schema public to authenticated;");
    await db.query(`insert into auth.users(id, email) values ($1, 'alice@x.com'), ($2, 'bob@x.com')`, [ALICE, BOB]);
    const school = await db.query(`insert into schools(slug, name) values ('test-u', 'Test U') returning id`);
    const prog = await db.query(
      `insert into programs(school_id, name, degree) values ($1, 'MS Finance', 'MS') returning id`,
      [school.rows[0].id],
    );
    await db.query(`insert into applications(user_id, program_id) values ($1, $2), ($3, $2)`, [ALICE, prog.rows[0].id, BOB]);
  });

  afterAll(async () => {
    await db?.end();
  });

  // a stand-in database accepts any column name; the real one refuses the whole read (file copies never ran, dec 2026)
  it("every column the code reads exists", async () => {
    const { rows } = await db.query(`select table_name || '.' || column_name as c from information_schema.columns where table_schema = 'public'`);
    const have = new Set(rows.map((r) => r.c as string));
    const tables = new Set([...have].map((c) => c.split(".")[0]));
    const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(`${dir}/${f}`).isDirectory() ? files(`${dir}/${f}`) : /\.(tsx?|mjs)$/.test(f) ? [`${dir}/${f}`] : []));
    // "a, b:c, other(d, e)" split at the commas outside brackets
    const parts = (s: string) => { const out = [""]; let deep = 0; for (const c of s) { if (c === "(") deep++; if (c === ")") deep--; if (c === "," && !deep) out.push(""); else out[out.length - 1] += c; } return out.map((x) => x.trim()).filter(Boolean); };
    let looked = 0;
    const wrong: string[] = [];
    const check = (table: string, list: string, where: string) => {
      for (const c of parts(list)) {
        const other = c.match(/^(?:\w+:)?(\w+)(?:!\w+)*\(([\s\S]*)\)$/);
        if (other) { if (tables.has(other[1])) check(other[1], other[2], where); continue; }
        const name = c.replace(/^\w+:(?!:)/, "").split(/->|::/)[0].trim();
        if (!/^\w+$/.test(name) || name === "count") continue;
        looked++;
        if (!have.has(`${table}.${name}`)) wrong.push(`${where} ${table}.${name}`);
      }
    };
    for (const f of [...files("src"), ...files("scripts")]) {
      const text = readFileSync(f, "utf8");
      for (const m of text.matchAll(/\.from\(\s*"(\w+)"\s*\)\s*\.select\(\s*(["`])([^"`$]*)\2/g)) {
        const where = `${f}:${text.slice(0, m.index).split("\n").length}`;
        if (tables.has(m[1])) check(m[1], m[3], where); else wrong.push(`${where} no table ${m[1]}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(looked).toBeGreaterThan(2000); // the reading itself still works
  });

  it("new users get a profile and the default dial", async () => {
    const { rows } = await db.query(`select capability, mode from grants where user_id = $1 order by capability`, [ALICE]);
    expect(rows.length).toBe(11);
    expect(rows.find((r) => r.capability === "sign").mode).toBe("approve");
    // nothing the agents write goes to a school or a referee before the applicant has read it (0057)
    expect(rows.find((r) => r.capability === "email.new_contact").mode).toBe("approve");
    expect(rows.find((r) => r.capability === "email.follow_up").mode).toBe("approve");
  });

  it("db transition table matches app-state.ts", async () => {
    const { rows } = await db.query(`select from_status, to_status from app_transitions`);
    const dbPairs = new Set(rows.map((r) => `${r.from_status}>${r.to_status}`));
    const tsPairs = new Set(APP_STATUSES.flatMap((f) => TRANSITIONS[f].map((t) => `${f}>${t}`)));
    expect(dbPairs).toEqual(tsPairs);
  });

  it("users only see their own rows", async () => {
    const n = await as(ALICE, async () => (await db.query(`select user_id from applications`)).rows);
    expect(n.length).toBe(1);
    expect(n[0].user_id).toBe(ALICE);
    const grants = await as(BOB, async () => (await db.query(`select distinct user_id from grants`)).rows);
    expect(grants).toEqual([{ user_id: BOB }]);
  });

  it("users cannot write events or flip their own applications from the client", async () => {
    await expect(
      as(ALICE, () => db.query(`insert into events(user_id, actor, action) values ($1, 'user', 'x')`, [ALICE])),
    ).rejects.toThrow(/row-level security/);
    const res = await as(ALICE, () => db.query(`update applications set status = 'shortlisted'`));
    expect(res.rowCount).toBe(0);
  });

  it("cannot submit without packet approval", async () => {
    const { rows } = await db.query(`select id from applications where user_id = $1`, [ALICE]);
    const id = rows[0].id;
    for (const s of ["shortlisted", "preparing", "ready_for_review"]) {
      await db.query(`update applications set status = $1 where id = $2`, [s, id]);
    }
    await expect(db.query(`update applications set status = 'submitted' where id = $1`, [id])).rejects.toThrow(/illegal/);
    // force the state without approval: trigger still blocks submit
    await db.query(`alter table applications disable trigger applications_transition`);
    await db.query(`update applications set status = 'packet_approved' where id = $1`, [id]);
    await db.query(`alter table applications enable trigger applications_transition`);
    await expect(db.query(`update applications set status = 'submitted' where id = $1`, [id])).rejects.toThrow(/packet not approved/);
    await db.query(`update applications set packet_approved_at = now() where id = $1`, [id]);
    await db.query(`update applications set status = 'submitted' where id = $1`, [id]);
    const after = await db.query(`select status, submitted_at from applications where id = $1`, [id]);
    expect(after.rows[0].status).toBe("submitted");
    expect(after.rows[0].submitted_at).not.toBeNull();
  });

  it("going back to preparing wipes the approval", async () => {
    const { rows } = await db.query(`select id from applications where user_id = $1`, [BOB]);
    const id = rows[0].id;
    for (const s of ["shortlisted", "preparing", "ready_for_review"]) {
      await db.query(`update applications set status = $1 where id = $2`, [s, id]);
    }
    await db.query(`update applications set status = 'packet_approved', packet_approved_at = now() where id = $1`, [id]);
    await db.query(`update applications set status = 'preparing' where id = $1`, [id]);
    const r = await db.query(`select packet_approved_at from applications where id = $1`, [id]);
    expect(r.rows[0].packet_approved_at).toBeNull();
  });

  it("users cannot raise their own plan, admin flag or budget from the browser", async () => {
    const res = await as(ALICE, () => db.query(`update profiles set plan = 'pro', is_admin = true, monthly_budget_usd = 1000`));
    expect(res.rowCount).toBe(0);
    const g = await as(ALICE, () => db.query(`update grants set ceiling_cents = 999999`));
    expect(g.rowCount).toBe(0);
    const a = await as(ALICE, () => db.query(`update approvals set status = 'approved'`));
    expect(a.rowCount).toBe(0);
  });

  it("mail tokens and runner tokens are invisible to users", async () => {
    await db.query(`insert into mail_accounts(user_id, email, refresh_token_enc) values ($1, 'a@x.com', 'enc')`, [ALICE]);
    await db.query(`insert into runner_tokens(user_id, token_hash) values ($1, 'h')`, [ALICE]);
    const m = await as(ALICE, async () => (await db.query(`select * from mail_accounts`)).rows);
    const t = await as(ALICE, async () => (await db.query(`select * from runner_tokens`)).rows);
    expect(m).toEqual([]);
    expect(t).toEqual([]);
  });

  it("going back to preparing clears the attestation and stops the runner", async () => {
    const { rows } = await db.query(`select id from applications where user_id = $1`, [BOB]);
    const id = rows[0].id;
    await db.query(`update applications set status = 'ready_for_review' where id = $1`, [id]);
    await db.query(
      `update applications set status = 'packet_approved', packet_approved_at = now(), attested_at = now(), attestation = 'x', runner_status = 'ready' where id = $1`,
      [id],
    );
    await db.query(`update applications set status = 'preparing' where id = $1`, [id]);
    const r = await db.query(`select attested_at, runner_status from applications where id = $1`, [id]);
    expect(r.rows[0].attested_at).toBeNull();
    expect(r.rows[0].runner_status).toBe("idle");
  });

  it("events are append-only", async () => {
    const { rows } = await db.query(`insert into events(user_id, actor, action) values ($1, 'agent:test', 'x') returning id`, [ALICE]);
    await expect(db.query(`update events set action = 'y' where id = $1`, [rows[0].id])).rejects.toThrow(/append-only/);
    await expect(db.query(`delete from events where id = $1`, [rows[0].id])).rejects.toThrow(/append-only/);
  });

  it("trigger functions are off the public API but still fire for roles that can't execute them", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const fn of ["handle_new_user()", "events_append_only()"]) {
        const { rows } = await db.query(`select has_function_privilege($1, $2, 'execute') as ok`, [role, `public.${fn}`]);
        expect(rows[0].ok).toBe(false);
      }
    }
    // stands in for supabase_auth_admin and the app: allowed to write the tables, no EXECUTE on the functions
    await db.query("begin");
    try {
      await db.query("create role trigger_probe nologin bypassrls");
      await db.query("grant usage on schema auth to trigger_probe; grant insert on auth.users to trigger_probe; grant usage on schema public to trigger_probe; grant select, insert, update on public.events to trigger_probe");
      await db.query("set local role trigger_probe");
      const uid = "00000000-0000-0000-0000-0000000000c1";
      await db.query(`insert into auth.users(id, email) values ($1, 'carol@x.com')`, [uid]);
      await db.query("reset role");
      const p = await db.query(`select count(*)::int as n from profiles where id = $1`, [uid]);
      expect(p.rows[0].n).toBe(1);
      const ev = await db.query(`insert into events(user_id, actor, action) values ($1, 'agent:test', 'x') returning id`, [uid]);
      await db.query("set local role trigger_probe");
      await expect(db.query(`update public.events set action = 'y' where id = $1`, [ev.rows[0].id])).rejects.toThrow(/append-only/);
    } finally {
      await db.query("rollback");
    }
  });

  it("sign grant cannot be loosened", async () => {
    await expect(
      db.query(`update grants set mode = 'auto' where user_id = $1 and capability = 'sign'`, [ALICE]),
    ).rejects.toThrow(/sign must stay/);
  });

  it("claim_jobs hands each due job to exactly one worker", async () => {
    await db.query(
      `insert into jobs(user_id, agent, task) select $1, 'system', 'ping' from generate_series(1, 3)`,
      [ALICE],
    );
    await db.query(`insert into jobs(user_id, agent, task, run_at) values ($1, 'system', 'later', now() + interval '1 hour')`, [ALICE]);
    const a = await db.query(`select id from claim_jobs('w1', 2)`);
    const b = await db.query(`select id from claim_jobs('w2', 5)`);
    expect(a.rowCount).toBe(2);
    expect(b.rowCount).toBe(1);
    const ids = new Set([...a.rows, ...b.rows].map((r) => r.id));
    expect(ids.size).toBe(3);
  });

  it("submission packs: one grant per payment, one credit per application, bonus first, never below zero", async () => {
    const school = (await db.query(`select id from schools limit 1`)).rows[0].id;
    const progs = (await db.query(`insert into programs(school_id, name, degree) values ($1, 'P1', 'MS'), ($1, 'P2', 'MS'), ($1, 'P3', 'MS'), ($1, 'P4', 'MS') returning id`, [school])).rows.map((r) => r.id);
    const apps = (await db.query(`insert into applications(user_id, program_id) select $1, unnest($2::uuid[]) returning id`, [ALICE, progs])).rows.map((r) => r.id);
    // every account starts with one free submission (0032); this test is about paid credits, so set it aside first
    await db.query(`update profiles set bonus_submissions = 0 where id = $1`, [ALICE]);
    expect((await db.query(`select grant_credits($1, 5, 'chk_1') as b`, [ALICE])).rows[0].b).toBe(5);
    expect((await db.query(`select grant_credits($1, 5, 'chk_1') as b`, [ALICE])).rows[0].b).toBe(-1); // the webhook and the return page both apply it
    expect((await db.query(`select reserve_submission($1, $2) as r`, [ALICE, apps[0]])).rows[0].r).toBe("credit");
    expect((await db.query(`select reserve_submission($1, $2) as r`, [ALICE, apps[0]])).rows[0].r).toBe("already"); // a retry doesn't charge again
    expect((await db.query(`select submission_credits as c from profiles where id = $1`, [ALICE])).rows[0].c).toBe(4);
    // someone else's application can't be charged to (or paid by) this account
    const bobApp = (await db.query(`select id from applications where user_id = $1 limit 1`, [BOB])).rows[0].id;
    expect((await db.query(`select reserve_submission($1, $2) as r`, [ALICE, bobApp])).rows[0].r).toBe("none");
    // an invite bonus is used before a paid credit
    await db.query(`update profiles set bonus_submissions = 1 where id = $1`, [ALICE]);
    expect((await db.query(`select reserve_submission($1, $2) as r`, [ALICE, apps[1]])).rows[0].r).toBe("bonus");
    expect((await db.query(`select submission_credits as c, bonus_submissions as b from profiles where id = $1`, [ALICE])).rows[0]).toEqual({ c: 4, b: 0 });
    // the last credit, raced by two runners on two applications: exactly one gets it
    await db.query(`update profiles set submission_credits = 1 where id = $1`, [ALICE]);
    const a = new Client({ connectionString: url }), b = new Client({ connectionString: url });
    await a.connect();
    await b.connect();
    const [ra, rb] = await Promise.all([a.query(`select reserve_submission($1, $2) as r`, [ALICE, apps[2]]), b.query(`select reserve_submission($1, $2) as r`, [ALICE, apps[3]])]);
    await a.end();
    await b.end();
    expect([ra.rows[0].r, rb.rows[0].r].sort()).toEqual(["credit", "none"]);
    expect((await db.query(`select submission_credits as c from profiles where id = $1`, [ALICE])).rows[0].c).toBe(0);
    const ledger = (await db.query(`select sum(delta)::int as s from credit_ledger where user_id = $1`, [ALICE])).rows[0].s;
    expect(ledger).toBe(5 - 2); // granted 5, two credits used (the bonus isn't a credit)
  });

  it("applicants can't grant or spend credits themselves", async () => {
    await as(ALICE, async () => {
      await expect(db.query(`select grant_credits($1, 5, 'free')`, [ALICE])).rejects.toThrow(/permission denied/);
    });
    await as(ALICE, async () => {
      // the browser can't write its own profile row at all (0007), so it can't top up credits either
      expect((await db.query(`update profiles set submission_credits = 99 where id = $1`, [ALICE])).rowCount).toBe(0);
    });
  });

  it("browser jobs only go to the runner function", async () => {
    await db.query(`insert into jobs(user_id, agent, task) values ($1, 'runner', 'run'), ($1, 'writer', 'draft')`, [ALICE]);
    const general = await db.query(`select agent from claim_jobs_for('w', 10, null)`);
    expect(general.rows.map((r) => r.agent)).not.toContain("runner");
    const browser = await db.query(`select agent from claim_jobs_for('w', 10, 'runner')`);
    expect(browser.rows.map((r) => r.agent)).toEqual(["runner"]);
  });

  it("takes the nearest closing date first, and what a student is waiting for before that", async () => {
    await db.query(`delete from jobs`);
    const sch = (await db.query(`select id from schools limit 1`)).rows[0].id;
    const app = async (name: string, days: number | null) => {
      const p = (await db.query(`insert into programs(school_id, name, degree) values ($1, $2, 'MS') returning id`, [sch, name])).rows[0].id;
      return (await db.query(`insert into applications(user_id, program_id, target_deadline) values ($1, $2, current_date + $3::int) returning id`, [ALICE, p, days])).rows[0].id as string;
    };
    const [far, soon, near, gone] = [await app("Far", 200), await app("Soon", 3), await app("Near", 30), await app("Gone", -2)];
    const art = (await db.query(`insert into artifacts(user_id, application_id, kind, title) values ($1, $2, 'sop', 'SOP') returning id`, [ALICE, near])).rows[0].id;
    const ver = (await db.query(`insert into artifact_versions(artifact_id, user_id, version, content, author) values ($1, $2, 1, 'x', 'agent:writer') returning id`, [art, ALICE])).rows[0].id;
    const job = (agent: string, task: string, payload: object, ago: string) => db.query(`insert into jobs(user_id, agent, task, payload, run_at) values ($1, $2, $3, $4, ${ago})`, [ALICE, agent, task, JSON.stringify(payload)]);
    await job("strategist", "plan", { applicationId: gone }, "now() - interval '9 days'");
    await job("recon", "research_program", {}, "now() - interval '8 days'");
    await job("strategist", "plan", { applicationId: far }, "now() - interval '7 days'");
    await job("redteam", "review", { versionId: ver }, "now() - interval '2 hours'");
    await job("writer", "draft", { artifactId: art }, "now() - interval '3 hours'");
    await job("strategist", "plan", { applicationId: soon }, "now() - interval '1 minute'");
    await job("system", "inbox", {}, "now() - interval '1 minute'");
    await job("intake", "extract", { documentId: "not-a-uuid" }, "'2000-01-01'");
    await job("strategist", "plan", { applicationId: "nonsense" }, "now() - interval '1 hour'");
    const order: string[] = [];
    for (let i = 0; i < 9; i++) {
      const { rows } = await db.query(`select agent, payload from claim_jobs_for('w', 1, null)`);
      const id = rows[0].payload.applicationId;
      order.push(id ? `${rows[0].agent}:${{ [far]: "far", [soon]: "soon", [near]: "near", [gone]: "gone" }[id as string] ?? "?"}` : rows[0].agent);
    }
    expect(order).toEqual(["intake", "system", "strategist:soon", "writer", "redteam", "recon", "strategist:far", "strategist:?", "strategist:gone"]);
  });

  it("while the AI is stopped, only the work named is handed out, and only to the server", async () => {
    await db.query(`delete from jobs`);
    await db.query(`insert into jobs(user_id, agent, task) values ($1, 'recon', 'discover'), ($1, 'advisor', 'destinations'), ($1, 'advisor', 'else')`, [ALICE]);
    const { rows } = await db.query(`select agent, task from claim_free_jobs('w', 10, array['advisor.destinations', 'funding.sweep'])`);
    expect(rows).toEqual([{ agent: "advisor", task: "destinations" }]);
    for (const call of [`claim_free_jobs('w', 1, array['x'])`, `claim_jobs_for('w', 1, null)`, `claim_jobs('w', 1)`]) await as(ALICE, async () => void (await expect(db.query(`select id from ${call}`)).rejects.toThrow(/permission denied/)));
  });

  it("deleting an application unlinks its events but keeps them, and nothing else can be edited", async () => {
    const sch = await db.query(`select id from schools limit 1`);
    const s = await db.query(`insert into programs(school_id, name, degree) values ($1, 'MS Data', 'MS') returning id`, [sch.rows[0].id]);
    const app = await db.query(`insert into applications(user_id, program_id) values ($1, $2) returning id`, [ALICE, s.rows[0].id]);
    const art = await db.query(`insert into artifacts(user_id, application_id, kind, title) values ($1, $2, 'sop', 'SOP') returning id`, [ALICE, app.rows[0].id]);
    const ver = await db.query(`insert into artifact_versions(artifact_id, user_id, version, content, author) values ($1, $2, 1, 'x', 'agent:writer') returning id`, [art.rows[0].id, ALICE]);
    const ev = await db.query(`insert into events(user_id, actor, action, application_id, artifact_version_id) values ($1, 'agent:test', 'drafted', $2, $3) returning id`, [ALICE, app.rows[0].id, ver.rows[0].id]);
    await db.query(`delete from applications where id = $1`, [app.rows[0].id]);
    const left = await db.query(`select application_id, artifact_version_id, action from events where id = $1`, [ev.rows[0].id]);
    expect(left.rows[0]).toEqual({ application_id: null, artifact_version_id: null, action: "drafted" });
    await expect(db.query(`update events set application_id = null, action = 'z' where id = $1`, [ev.rows[0].id])).rejects.toThrow(/append-only/);
  });

  it("after an admission: an offer can be accepted and taken back, and the move is the applicant's own", async () => {
    const sch = await db.query(`select id from schools limit 1`);
    const s = await db.query(`insert into programs(school_id, name, degree) values ($1, 'MSc Move', 'MSc') returning id`, [sch.rows[0].id]);
    const app = await db.query(`insert into applications(user_id, program_id, status, packet_approved_at) values ($1, $2, 'packet_approved', now()) returning id`, [ALICE, s.rows[0].id]);
    const id = app.rows[0].id;
    for (const to of ["submitted", "admitted", "accepted", "admitted", "declined", "admitted"]) await db.query(`update applications set status = $2 where id = $1`, [id, to]);
    await expect(db.query(`update applications set status = 'submitted' where id = $1`, [id])).resolves.toBeTruthy(); // admitted -> submitted (0036)
    await db.query(`update applications set status = 'admitted' where id = $1`, [id]);
    await db.query(`update applications set status = 'accepted' where id = $1`, [id]);
    await expect(db.query(`update applications set status = 'declined' where id = $1`, [id])).rejects.toThrow(/illegal application transition/);

    await db.query(`insert into move_plans(application_id, user_id, city, home_airport) values ($1, $2, 'Toronto', 'LOS')`, [id, ALICE]);
    await expect(db.query(`insert into move_plans(application_id, user_id, home_airport) values ($1, $2, 'lagos')`, [id, ALICE])).rejects.toThrow();
    await db.query(`insert into sponsor_contacts(user_id, application_id, name, email, relationship) values ($1, $2, 'Ada', 'ada@firm.com', 'manager')`, [ALICE, id]);
    await expect(db.query(`insert into sponsor_contacts(user_id, name, email, relationship) values ($1, 'Ada again', 'ada@firm.com', 'manager')`, [ALICE])).rejects.toThrow();
    await db.query(`insert into city_picks(city, kind, title, source) values ('toronto, canada', 'event', 'Jazz night', 'test')`);
    // the owner reads their own move; someone else sees nothing; city picks are shared
    const mine = await as(ALICE, () => db.query(`select count(*)::int as n from move_plans`));
    expect(mine.rows[0].n).toBe(1);
    const other = await as(BOB, () => db.query(`select (select count(*) from move_plans)::int as m, (select count(*) from sponsor_contacts)::int as s, (select count(*) from city_picks)::int as c`));
    expect(other.rows[0]).toEqual({ m: 0, s: 0, c: 1 });
    // caches and progress tokens are server-only
    await db.query(`insert into tool_cache(key, provider, endpoint, expires_at) values ('k', 'jinko', '/flights/search', now() + interval '1 hour')`);
    await db.query(`insert into progress_links(token, user_id) values ('abcdefghijklmnopqrstuvwx', $1)`, [ALICE]);
    const hidden = await as(ALICE, () => db.query(`select (select count(*) from tool_cache)::int as t, (select count(*) from progress_links)::int as p`));
    expect(hidden.rows[0]).toEqual({ t: 0, p: 0 });
  });

  it("a payment and its credits go in together, once, and heal if the credits were missed (0054)", async () => {
    const pay = (ref: string, app: string | null = null) => db.query(`select record_payment($1, $2, 'pack', $3, null, 10000, 'NGN', '{}', 60, 'pack', now() + interval '30 days') as r`, [ref, ALICE, app]).then((r) => r.rows[0].r);
    const bal = async () => (await db.query(`select coalesce(sum(remaining), 0)::int as n from credit_grants where user_id = $1 and source = 'pack'`, [ALICE])).rows[0].n;
    const was = await bal();
    expect(await pay("pay_1", "00000000-0000-0000-0000-0000000000ff")).toBe("new"); // that application was deleted: the payment still counts
    expect(await pay("pay_1")).toBe("already");
    expect(await bal()).toBe(was + 60);
    // the old failure: on record, without its credits
    await db.query(`insert into billing_events(reference, user_id, kind, amount, currency) values ('pay_2', $1, 'pack', 10000, 'NGN')`, [ALICE]);
    expect(await pay("pay_2")).toBe("healed");
    expect(await bal()).toBe(was + 120);
    await expect(db.query(`select record_payment('pay_3', gen_random_uuid(), 'pack', null, null, 1, 'NGN', '{}', 60, 'pack', now())`)).rejects.toThrow(/no account/);
    expect((await db.query(`select count(*)::int as n from billing_events where reference = 'pay_3'`)).rows[0].n).toBe(0);
    await as(ALICE, async () => {
      await expect(db.query(`select record_payment('free', $1, 'pack', null, null, 1, 'NGN', '{}', 600, 'pack', now())`, [ALICE])).rejects.toThrow(/permission denied/);
    });
  });

  it("bought credits don't run out while the AI is down (0054)", async () => {
    const at = async () => Date.parse((await db.query(`select expires_at from credit_grants where reference = 'pay_1'`)).rows[0].expires_at);
    const before = await at();
    await db.query(`select pause_credit_expiry(false)`);
    expect(await at()).toBe(before);
    await db.query(`select pause_credit_expiry(true)`); // the outage starts
    await db.query(`update billing_settings set value = (now() - interval '2 days')::text where key = 'credit_expiry_clock'`);
    await db.query(`select pause_credit_expiry(false)`); // back after two days
    expect(Math.round((await at() - before) / 3_600_000)).toBe(48);
    await db.query(`select pause_credit_expiry(false)`);
    expect(Math.round((await at() - before) / 3_600_000)).toBe(48);
  });

  it("the browser sees its own awards, and none of the agents' instructions (0055)", async () => {
    const [mine, theirs] = (await db.query(`insert into funding_opportunities(name, kind) values ('Mine', 'scholarship'), ('Not mine', 'scholarship') returning id`)).rows.map((r) => r.id);
    await db.query(`insert into user_funding(user_id, opportunity_id) values ($1, $2)`, [ALICE, mine]);
    const seen = await as(ALICE, () => db.query(`select id from funding_opportunities`));
    expect(seen.rows.map((r) => r.id)).toContain(mine);
    expect(seen.rows.map((r) => r.id)).not.toContain(theirs);
    // every function says where it looks names up, and every link between tables has an index
    const loose = await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f' and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`);
    expect(loose.rows).toEqual([]);
    const bare = await db.query(`select tablename, policyname from pg_policies where schemaname = 'public' and regexp_replace(coalesce(qual, '') || coalesce(with_check, ''), 'select auth\\.uid\\(\\)', '', 'gi') like '%auth.uid()%'`);
    expect(bare.rows).toEqual([]);
    const unindexed = await db.query(`select c.conrelid::regclass::text as t, a.attname as col from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1] where c.contype = 'f' and c.connamespace = 'public'::regnamespace and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])`);
    expect(unindexed.rows).toEqual([]);
  });

  it("a sign-up that wasn't genuine pays its creator nothing (0058)", async () => {
    const people = Array.from({ length: 4 }, (_, i) => `00000000-0000-0000-0000-0000000000c${i}`);
    for (const [i, id] of people.entries()) await db.query(`insert into auth.users(id, email) values ($1, $2)`, [id, `c${i}@x.com`]);
    const [maker, ...joined] = people;
    const c = (await db.query(`insert into creators(user_id, name, status) values ($1, 'C', 'active') returning id`, [maker])).rows[0].id;
    // three sign-ups past their two weeks, one of them with a pack, and a milestone at three
    for (const [i, u] of joined.entries()) await db.query(`insert into creator_referrals(creator_id, user_id, status, earn_usd, release_at, pack_usd, pack_status) values ($1, $2, 'qualified', 0.5, now() - interval '1 day', $3, $4)`, [c, u, i ? 0 : 2, i ? "none" : "released"]);
    await db.query(`insert into creator_bonuses(creator_id, kind, amount_usd, release_at, status) values ($1, 'milestone_3', 5, now(), 'released')`, [c]);
    const payable = async () => Number((await db.query(`select payable_usd from creator_balance_usd($1)`, [c])).rows[0].payable_usd);
    expect(await payable()).toBe(8.5);
    await db.query(`update creator_referrals set status = 'rejected' where user_id = $1`, [joined[0]]);
    // its 0.50, its pack's 2, and the milestone it made up
    expect(await payable()).toBe(1);
    // and a pack it buys later earns nothing
    await db.query(`update creator_referrals set pack_status = 'none', pack_usd = 0, created_at = now() - interval '1 day' where user_id = $1`, [joined[0]]);
    await db.query(`insert into billing_events(reference, user_id, kind) values ('pack-c1', $1, 'pack')`, [joined[0]]);
    await db.query(`select creator_award_packs()`);
    expect((await db.query(`select pack_status from creator_referrals where user_id = $1`, [joined[0]])).rows[0].pack_status).toBe("none");
  });

  it("credits set aside come back when nothing went in, and are spent once when it did", async () => {
    const bal = async () => (await db.query(`select credit_balance($1) as n`, [ALICE])).rows[0].n as number;
    await db.query(`select grant_wallet($1, 30, 'grant', null, 'test-hold')`, [ALICE]);
    const start = await bal();
    const run = async (sql: string, args: unknown[]) => Object.values((await db.query(sql, args)).rows[0])[0];
    expect(await run(`select use_credits($1, 'request', 'm1', 1, true)`, [ALICE])).toBe("ok");
    expect(await run(`select use_credits($1, 'request', 'm1', 1, true)`, [ALICE])).toBe("already");
    expect(await bal()).toBe(start - 1);
    expect(await run(`select release_credits($1, 'request', 'm1')`, [ALICE])).toBe(1);
    expect(await bal()).toBe(start);
    // scheduled again, and this time it goes
    expect(await run(`select use_credits($1, 'request', 'm1', 1, true)`, [ALICE])).toBe("ok");
    expect(await run(`select settle_credits($1, 'request', 'm1')`, [ALICE])).toBe("ok");
    expect(await run(`select settle_credits($1, 'request', 'm1')`, [ALICE])).toBe("already");
    expect(await run(`select release_credits($1, 'request', 'm1')`, [ALICE])).toBe(0);
    expect(await bal()).toBe(start - 1);
  });

  it("a free submission kept for an application that never went in comes back once (0058)", async () => {
    const prog = (await db.query(`select id from programs limit 1`)).rows[0].id;
    const other = (await db.query(`insert into programs(school_id, name, degree) select school_id, 'MA Law', 'MA' from programs where id = $1 returning id`, [prog])).rows[0].id;
    const app = (await db.query(`insert into applications(user_id, program_id) values ($1, $2) returning id`, [BOB, other])).rows[0].id;
    await db.query(`update profiles set bonus_submissions = 1 where id = $1`, [BOB]);
    const left = async () => (await db.query(`select bonus_submissions as n from profiles where id = $1`, [BOB])).rows[0].n;
    expect((await db.query(`select reserve_submission($1, $2) as r`, [BOB, app])).rows[0].r).toBe("bonus");
    expect(await left()).toBe(0);
    const back = async () => (await db.query(`select release_free_submission($1, $2) as r`, [BOB, app])).rows[0].r;
    expect(await back()).toBe(true);
    expect(await back()).toBe(false);
    expect(await left()).toBe(1);
    // one the school has keeps it
    await db.query(`select reserve_submission($1, $2)`, [BOB, app]);
    await db.query(`update applications set submitted_at = now() where id = $1`, [app]);
    expect(await back()).toBe(false);
    expect(await left()).toBe(0);
  });

  it("deleting a user cascades cleanly, events included", async () => {
    await db.query(`insert into events(user_id, actor, action) values ($1, 'agent:test', 'x')`, [BOB]);
    const bobApp = await db.query(`select id from applications where user_id = $1 limit 1`, [BOB]);
    await db.query(`insert into events(user_id, actor, action, application_id) values ($1, 'agent:test', 'y', $2)`, [BOB, bobApp.rows[0].id]);
    await db.query(`delete from auth.users where id = $1`, [BOB]);
    const { rows } = await db.query(`select count(*)::int as n from grants where user_id = $1`, [BOB]);
    expect(rows[0].n).toBe(0);
    const ev = await db.query(`select count(*)::int as n from events where user_id = $1`, [BOB]);
    expect(ev.rows[0].n).toBe(0);
  });
});
