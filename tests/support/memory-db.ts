// a small stand-in for the Supabase client: tables as arrays, the filters the code uses, and the same shape of answer.
// column names aren't checked here (tests/db.test.ts compares them with the real tables)
type Row = Record<string, unknown>;
const get = (r: Row, path: string) => path.split(/->>?|\./).reduce<unknown>((v, k) => (v as Row | null | undefined)?.[k], r);

const cmp = (a: unknown, b: unknown) => (typeof a === "number" && typeof b === "number" ? a - b : String(a) < String(b) ? -1 : String(a) === String(b) ? 0 : 1);

// serial: tables whose ids count up as numbers
export function memoryDb(tables: Record<string, Row[]>, serial: string[] = []) {
  let n = 0;
  const from = (t: string) => {
    const rows = (tables[t] ??= []);
    const tests: ((r: Row) => boolean)[] = [];
    let op: { kind: "select" | "insert" | "update" | "delete" | "upsert"; data?: Row | Row[] } = { kind: "select" };
    let max = Infinity;
    let sort: { k: string; up: boolean } | null = null;
    const run = () => {
      if (op.kind === "insert" || op.kind === "upsert") {
        const made = [op.data!].flat().map((r) => ({ id: serial.includes(t) ? ++n : `${t}-${++n}`, created_at: new Date(1766500000000 + n * 1000).toISOString(), ...r }));
        rows.push(...made);
        return made;
      }
      let hit = rows.filter((r) => tests.every((f) => f(r)));
      if (op.kind === "update") hit.forEach((r) => Object.assign(r, op.data));
      if (op.kind === "delete") for (const r of hit) rows.splice(rows.indexOf(r), 1);
      if (sort) hit = [...hit].sort((a, b) => cmp(get(a, sort!.k), get(b, sort!.k)) * (sort!.up ? 1 : -1));
      return hit.slice(0, max);
    };
    const q = {
      select: () => q,
      insert: (data: Row | Row[]) => ((op = { kind: "insert", data }), q),
      upsert: (data: Row | Row[]) => ((op = { kind: "upsert", data }), q),
      update: (data: Row) => ((op = { kind: "update", data }), q),
      delete: () => ((op = { kind: "delete" }), q),
      eq: (k: string, v: unknown) => (tests.push((r) => get(r, k) === v), q),
      neq: (k: string, v: unknown) => (tests.push((r) => get(r, k) !== v), q),
      in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(get(r, k))), q),
      is: (k: string, v: unknown) => (tests.push((r) => (get(r, k) ?? null) === v), q),
      not: (k: string, o: string, v: unknown) => (tests.push((r) => (o === "is" ? (get(r, k) ?? null) !== v : true)), q),
      gt: (k: string, v: unknown) => (tests.push((r) => cmp(get(r, k), v) > 0), q),
      gte: (k: string, v: unknown) => (tests.push((r) => cmp(get(r, k), v) >= 0), q),
      lt: (k: string, v: unknown) => (tests.push((r) => cmp(get(r, k), v) < 0), q),
      lte: (k: string, v: unknown) => (tests.push((r) => cmp(get(r, k), v) <= 0), q),
      ilike: (k: string, v: string) => (tests.push((r) => new RegExp(`^${v.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*")}$`, "i").test(String(get(r, k) ?? ""))), q),
      like: (k: string, v: string) => (tests.push((r) => new RegExp(`^${v.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*")}$`).test(String(get(r, k) ?? ""))), q),
      contains: (k: string, v: Row) => (tests.push((r) => Object.entries(v).every(([key, want]) => JSON.stringify((get(r, k) as Row | null)?.[key]) === JSON.stringify(want))), q),
      // only the one that leaves out a kind of question (lib/portal-questions FORMS); any other is taken as met
      or: (s: string) => {
        const not = s?.match(/^field_type\.is\.null,field_type\.neq\.(\w+)$/)?.[1];
        if (not) tests.push((r) => r.field_type !== not);
        return q;
      },
      order: (k: string, o?: { ascending?: boolean }) => ((sort = { k, up: o?.ascending !== false }), q),
      limit: (m: number) => ((max = m), q),
      range: () => q,
      abortSignal: () => q,
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      single: async () => {
        const r = run()[0];
        return r ? { data: r, error: null } : { data: null, error: { message: "no rows" } };
      },
      then: (ok: (v: { data: Row[]; error: null; count: number }) => unknown) => {
        const d = run();
        return Promise.resolve({ data: d, error: null, count: d.length }).then(ok);
      },
    };
    return q;
  };
  return { from, tables };
}
