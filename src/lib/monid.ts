import "server-only";
import { createHash } from "node:crypto";
import { admin } from "@/lib/supabase/admin";

// Monid (monid.ai): one key, one balance, thousands of data tools from many providers, paid per call (founder's
// account, 4 dec 2026). Ivyward calls its REST API from the server (not the MCP endpoint, which signs in
// interactively): flights, stays, cars, events and places for an admitted applicant's move. the key is set by the
// founder in the environment (MONID_API_KEY); without it every caller falls back to search links (lib/travel-links).
//
// Monid documents the request envelope, not each provider's inputs, and its docs and OpenAPI file disagree on the
// envelope's "input" (flat, or {body, queryParams, pathParams}). so nothing here guesses: an endpoint's input schema
// is read from Monid itself (inspect, free) and the inputs are composed against it (lib/monid-agent).

const BASE = () => (process.env.MONID_API_URL || "https://api.monid.ai").replace(/\/$/, "");
const KEY = () => process.env.MONID_API_KEY;
export const monidReady = () => !!KEY();

export class MonidError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string | null = null,
  ) {
    super(`monid: ${message}`);
  }
}

// money as Monid reports it: {value, unit, currency}
type Money = { value?: number; unit?: string; currency?: string } | null | undefined;
export function toUsd(m: Money): number {
  const v = Number(m?.value ?? 0);
  if (!Number.isFinite(v) || v <= 0) return 0;
  const unit = String(m?.unit ?? "DOLLAR").toUpperCase();
  const usd = unit === "MICRO_DOLLAR" ? v / 1e6 : unit === "CENT" ? v / 100 : v;
  return Math.round(usd * 1e6) / 1e6;
}

export type RunBody = {
  runId?: string;
  status?: string; // READY, RUNNING, STOPPING, COMPLETED, FAILED, BLOCKED, STOPPED, TIMED_OUT
  output?: unknown;
  reason?: string;
  providerResponse?: { httpStatus?: number; error?: unknown };
  billing?: { reportedCost?: Money; actualCost?: Money; calculatedCost?: Money };
  message?: string;
  errorCode?: string;
  code?: number;
};

export const TERMINAL = new Set(["COMPLETED", "FAILED", "BLOCKED", "STOPPED", "TIMED_OUT"]);

// what a finished run means: its output and cost, or the error to raise. pure, so it's tested.
export function settleRun(httpStatus: number, body: RunBody): { output: unknown; costUsd: number; runId: string } {
  const status = String(body.status ?? "").toUpperCase();
  const cost = toUsd(body.billing?.reportedCost ?? body.billing?.actualCost);
  if (status === "BLOCKED") throw new MonidError(body.reason || "a workspace control blocked the run", httpStatus, "BLOCKED");
  if (status === "TIMED_OUT" || httpStatus === 408) throw new MonidError("the provider took too long", 408, "TIMED_OUT");
  if (status === "FAILED" || status === "STOPPED") throw new MonidError(body.message || "the run failed", httpStatus, status);
  const provider = Number(body.providerResponse?.httpStatus ?? 200);
  if (provider >= 400) throw new MonidError(`the provider answered ${provider}`, provider, "PROVIDER");
  return { output: body.output ?? null, costUsd: cost, runId: body.runId ?? "" };
}

// the errors Monid itself returns (not a provider's): plain words for the operator and the logs
export function monidFailure(status: number, body: RunBody): MonidError {
  if (status === 401 || status === 403) return new MonidError("the API key was refused (check MONID_API_KEY and its runs:create scope)", status, body.errorCode ?? null);
  if (status === 402) return new MonidError("the Monid wallet balance is too low: top it up at app.monid.ai", 402, "WALLET");
  if (status === 410) return new MonidError("this tool was retired by its provider", 410, "ENDPOINT_RETIRED");
  if (status === 404) return new MonidError("no such tool at this provider", 404, body.errorCode ?? null);
  if (status === 429) return new MonidError("rate limited", 429, "RATE_LIMITED");
  return new MonidError(body.message || `request failed (${status})`, status, body.errorCode ?? null);
}

async function call(path: string, init: { method?: string; body?: unknown; idempotencyKey?: string }): Promise<{ status: number; body: RunBody & Record<string, unknown> }> {
  const key = KEY();
  if (!key) throw new MonidError("MONID_API_KEY isn't set", 0, "NO_KEY");
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${BASE()}${path}`, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: { authorization: `Bearer ${key}`, ...(init.body ? { "content-type": "application/json" } : {}), ...(init.idempotencyKey ? { "idempotency-key": init.idempotencyKey } : {}) },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      signal: AbortSignal.timeout(60_000),
    });
    const body = (await res.json().catch(() => ({}))) as RunBody & Record<string, unknown>;
    // rate limited, or the same idempotency key still in flight: wait as told (briefly) and try once more
    if ((res.status === 429 || res.status === 409) && attempt === 0) {
      const wait = Math.min(10, Number(res.headers.get("retry-after")) || 2);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    return { status: res.status, body };
  }
}

// one tool call: synchronous providers answer at once; asynchronous ones are polled until they finish
export async function runEndpoint(provider: string, endpoint: string, input: unknown, o: { maxCostUsd?: number; idempotencyKey?: string; tag?: string; waitMs?: number } = {}): Promise<{ output: unknown; costUsd: number; runId: string }> {
  const r = await call("/v1/run", { body: { provider, endpoint, input, ...(o.maxCostUsd != null ? { maxCost: Math.round(o.maxCostUsd * 1e6) / 1e6 } : {}), ...(o.tag ? { tag: o.tag.slice(0, 128) } : {}) }, idempotencyKey: o.idempotencyKey });
  // a provider's own error comes back with its status and a run body (it carries a runId); Monid's own errors don't
  if (r.status >= 400 && !r.body.runId) throw monidFailure(r.status, r.body);
  if (r.status === 502) throw new MonidError("the provider's own account had a problem", 502, "PROVIDER_402");
  let body = r.body;
  if (r.status === 202 || !TERMINAL.has(String(body.status ?? "").toUpperCase())) {
    const until = Date.now() + (o.waitMs ?? 90_000);
    while (Date.now() < until) {
      await new Promise((res) => setTimeout(res, 2000));
      const p = await call(`/v1/runs/${encodeURIComponent(String(body.runId ?? ""))}`, { method: "GET" });
      if (p.status >= 400 && !p.body.runId) throw monidFailure(p.status, p.body);
      body = p.body;
      if (TERMINAL.has(String(body.status ?? "").toUpperCase())) break;
    }
    if (!TERMINAL.has(String(body.status ?? "").toUpperCase())) throw new MonidError("the provider is still working: try again shortly", 408, "TIMED_OUT");
  }
  return settleRun(r.status === 202 ? 200 : r.status, body);
}

// an endpoint's input as a JSON Schema the model can fill. Monid's docs show {inputSchema}; its OpenAPI file shows
// {input: {body, queryParams, pathParams}}. both are read; the second becomes one object with those three parts
// (and the run's input is sent the same way). pure, so it's tested.
export type JsonSchema = Record<string, unknown>;
export function inputSchemaFrom(inspected: Record<string, unknown>): { schema: JsonSchema; composite: boolean } | null {
  const flat = inspected.inputSchema;
  if (flat && typeof flat === "object" && !Array.isArray(flat)) return { schema: flat as JsonSchema, composite: false };
  const parts = inspected.input as Record<string, unknown> | undefined;
  if (parts && typeof parts === "object") {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const k of ["body", "queryParams", "pathParams"]) {
      const s = parts[k] as JsonSchema | null | undefined;
      if (s && typeof s === "object" && Object.keys(s).length) {
        properties[k] = s;
        if (Array.isArray(s.required) && s.required.length) required.push(k);
      }
    }
    if (Object.keys(properties).length) return { schema: { type: "object", properties, required }, composite: true };
  }
  return null;
}

const hash = (...xs: unknown[]) => createHash("sha256").update(JSON.stringify(xs)).digest("hex");

// cached for a week: schemas change rarely, and inspecting is free but slow
export async function inspectEndpoint(provider: string, endpoint: string): Promise<{ schema: JsonSchema; composite: boolean; description: string }> {
  const key = `inspect:${hash(provider, endpoint)}`;
  const db = admin();
  const { data: hit } = await db.from("tool_cache").select("output").eq("key", key).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (hit?.output) return hit.output as { schema: JsonSchema; composite: boolean; description: string };
  const r = await call("/v1/inspect", { body: { provider, endpoint } });
  if (r.status >= 400) throw monidFailure(r.status, r.body);
  const s = inputSchemaFrom(r.body);
  if (!s) throw new MonidError(`no input schema for ${provider} ${endpoint}`, 200, "NO_SCHEMA");
  const out = { ...s, description: String(r.body.description ?? r.body.summary ?? "").slice(0, 600) };
  await db.from("tool_cache").upsert({ key, provider, endpoint, output: out, cost_usd: 0, expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString() });
  return out;
}

// cached results: the same search within its time to live isn't paid for twice
export const resultKey = (provider: string, endpoint: string, input: unknown) => `run:${hash(provider, endpoint, input)}`;
export async function cachedResult(provider: string, endpoint: string, input: unknown): Promise<unknown | undefined> {
  const { data } = await admin().from("tool_cache").select("output").eq("key", resultKey(provider, endpoint, input)).gt("expires_at", new Date().toISOString()).maybeSingle();
  return data ? data.output : undefined;
}
export async function cacheResult(provider: string, endpoint: string, input: unknown, output: unknown, costUsd: number, ttlHours: number) {
  await admin()
    .from("tool_cache")
    .upsert({ key: resultKey(provider, endpoint, input), provider, endpoint, output: output ?? null, cost_usd: costUsd, expires_at: new Date(Date.now() + ttlHours * 3_600_000).toISOString() });
}

// the wallet, for the operator console
export async function walletBalance(): Promise<{ balance: number; held: number } | null> {
  if (!monidReady()) return null;
  const r = await call("/v1/wallet/balance", { method: "GET" });
  if (r.status >= 400) return null;
  const b = r.body as Record<string, unknown>;
  const money = (x: unknown) => (x && typeof x === "object" ? Number((x as { value?: number }).value ?? 0) : Number(x ?? 0));
  return { balance: money(b.balance), held: money(b.held) };
}
