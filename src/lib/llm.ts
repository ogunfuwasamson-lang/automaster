import "server-only";
import { lessonsFor, taskOf } from "@/lib/lessons";
import Anthropic from "@anthropic-ai/sdk";
import type { ContentBlockParam, Message, TextBlockParam } from "@anthropic-ai/sdk/resources/messages/messages";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type * as z from "zod/v4";
import { admin } from "@/lib/supabase/admin";
import { assertBudget } from "@/lib/budget";
import { costOf } from "@/lib/pricing";
import { assertAiAvailable, tripAi } from "@/lib/ai-health";
import { regionOfCountry } from "@/lib/admission-rules";

// model tiers, chosen for a $25/user/month budget:
// - write: essays, red team, strategy, profile cleanup. quality matters, volume is low.
// - chat:  the interviewer. conversational quality matters, calls are small.
// - cheap: web research loops and turning notes into structured data. this is where the tokens go,
//          so it runs on haiku (~20x cheaper than sonnet).
// - expert: the few calls where a mistake loses an application: a portal page the other models gave up on, the last
//           look before Submit, the fact check on essays. opus, thinking.
export const MODELS = {
  expert: process.env.AGENT_MODEL_EXPERT ?? "claude-opus-5-5",
  write: process.env.AGENT_MODEL_WRITE ?? "claude-sonnet-5-5",
  chat: process.env.AGENT_MODEL_CHAT ?? "claude-sonnet-5-5",
  cheap: process.env.AGENT_MODEL_CHEAP ?? "claude-haiku-5-5",
} as const;
export type Tier = keyof typeof MODELS;

let client: Anthropic | null = null;
export function llm() {
  if (!client) client = new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

// system prompts are stable per agent: mark them cacheable so repeat calls pay ~5% for them
export function cachedSystem(text: string): TextBlockParam[] {
  return [{ type: "text", text, cache_control: { type: "ephemeral" } }];
}

// one run's calls (usually one; two when a cut-off answer was asked again), each priced on its own:
// haiku's price tier goes by each prompt's length
export function usageTotals(model: string, calls: Message["usage"][]) {
  let input = 0;
  let output = 0;
  let cost = 0;
  for (const u of calls) {
    input += u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
    output += u.output_tokens;
    cost += costOf(model, u);
  }
  return { input, output, cost: Math.round(cost * 1e6) / 1e6 };
}

export async function recordUsage(runId: string, model: string, calls: Message["usage"][], extra: Record<string, unknown> = {}) {
  const t = usageTotals(model, calls);
  await admin()
    .from("agent_runs")
    .update({
      input_tokens: t.input,
      output_tokens: t.output,
      cost_usd: t.cost,
      ...extra,
    })
    .eq("id", runId);
}

interface RunArgs<S extends z.ZodType> {
  userId: string;
  agent: string;
  jobId?: string;
  tier?: Tier;
  promptVersion?: string;
  system: string;
  // stable context reused across calls (fact sheet, brief): sent first and cached
  cachePrefix?: string;
  prompt: string | ContentBlockParam[];
  schema: S;
  maxTokens?: number;
  // the portal host or school the call is about, so lessons about that place come along
  topic?: string | null;
  // think before answering, at this depth (adaptive thinking; the model decides how much). for judgement calls:
  // ambiguous form questions, plans, fact checks. off by default: most calls are lookups and formatting
  think?: "low" | "medium" | "high";
  // false for the learning loop's own calls
  lessons?: boolean;
}

// one structured call: budget-checked, metered, logged to agent_runs.
export async function runStructured<S extends z.ZodType>(args: RunArgs<S>): Promise<{ output: z.infer<S>; runId: string }> {
  await assertAiAvailable();
  await assertBudget(args.userId, args.agent);
  const db = admin();
  const model = MODELS[args.tier ?? "write"];
  // what the agents have learned that applies to this call
  const learned = args.lessons === false ? { ids: [], text: "" } : await lessonsFor({ agent: args.agent, task: taskOf(args.promptVersion), topic: args.topic ?? null, userId: args.userId });
  if (learned.text) args = { ...args, system: `${args.system}\n\n${learned.text}` };
  const { data: run, error } = await db
    .from("agent_runs")
    .insert({
      user_id: args.userId,
      job_id: args.jobId ?? null,
      agent: args.agent,
      model,
      prompt_version: args.promptVersion ?? "v1",
      ...(learned.ids.length ? { lesson_ids: learned.ids } : {}),
      // never store file bytes in the run log, just a marker
      input: {
        system: args.system.slice(0, 4000),
        prompt:
          typeof args.prompt === "string"
            ? args.prompt.slice(0, 20000)
            : args.prompt.map((b) => (b.type === "text" ? { type: "text", text: b.text.slice(0, 20000) } : { type: b.type, omitted: true })),
      },
    })
    .select("id")
    .single();
  if (error) throw new Error(`agent_runs insert failed: ${error.message}`);

  const content: ContentBlockParam[] = [
    ...(args.cachePrefix ? [{ type: "text" as const, text: args.cachePrefix, cache_control: { type: "ephemeral" as const } }] : []),
    ...(typeof args.prompt === "string" ? [{ type: "text" as const, text: args.prompt }] : args.prompt),
  ];

  let msg: Message | null = null;
  // a cut-off first answer is billed too: carry its usage into what the run records
  let earlier: Message["usage"] | null = null;
  const billed = (m: Message | null) => [...(earlier ? [earlier] : []), ...(m ? [m.usage] : [])];
  try {
    // stream so long outputs never hit http timeouts; parse ourselves so failures say why.
    // an answer cut off by the token limit comes back as unparseable json: ask once more with room to finish.
    let limit = (args.maxTokens ?? 8000) + (args.think && !model.includes("haiku") ? { low: 2000, medium: 6000, high: 12000 }[args.think] : 0);
    for (let attempt = 0; ; attempt++) {
      try {
        msg = await llm()
          .messages.stream({
            model,
            max_tokens: limit,
            system: cachedSystem(args.system),
            messages: [{ role: "user", content }],
            // sonnet/opus 5.5 think by default (and it eats max_tokens): off unless the call asks for it, at the depth
            // it asks for. haiku doesn't take the setting, and opus refuses "between_tools" (25 nov 2026: two
            // application-site searches failed on it), so opus without a depth gets no setting at all.
            ...thinkingFor(model, args.think),
            // only the schema goes to the model; parsing is ours (below), so a label that comes back as "Reach" or
            // "United States" is repaired instead of failing the whole call
            output_config: { format: { type: "json_schema" as const, schema: zodOutputFormat(args.schema).schema }, ...(args.think && !model.includes("haiku") ? { effort: args.think } : {}) },
          })
          .finalMessage();
        if (msg.stop_reason === "max_tokens" && attempt === 0) throw new Error("Failed to parse structured output: cut off");
        break;
      } catch (e) {
        if (attempt === 0 && /Failed to parse structured output|max_tokens/i.test(String(e))) {
          if (msg) earlier = msg.usage;
          msg = null;
          limit = Math.min(16_000, Math.max(limit * 3, 2000));
          continue;
        }
        throw e;
      }
    }
    if (!msg) throw new Error("no response from the model");
    const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    if (msg.stop_reason !== "end_turn") {
      throw new Error(`model stopped early (stop_reason=${msg.stop_reason}, ${msg.usage.output_tokens} output tokens)`);
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch (pe) {
      throw new Error(`unparseable output (${String(pe)}); tail: ${text.slice(-200)}`);
    }
    let checked = args.schema.safeParse(json);
    if (!checked.success) checked = args.schema.safeParse(repairEnums(json, checked.error.issues));
    if (!checked.success) throw new Error(`output failed schema: ${checked.error.message.slice(0, 500)}`);
    const output = checked.data;
    await recordUsage(run.id, model, billed(msg), { status: "done", output, finished_at: new Date().toISOString() });
    return { output: output as z.infer<S>, runId: run.id as string };
  } catch (e) {
    // a failed call that reached the model was still billed: meter it
    if (msg || earlier) await recordUsage(run.id, model, billed(msg), {});
    await db.from("agent_runs").update({ status: "failed", error: String(e), finished_at: new Date().toISOString() }).eq("id", run.id);
    await tripAi(e).catch(() => {});
    throw e;
  }
}

// the thinking setting each model takes (see the call above)
export function thinkingFor(model: string, think: unknown): { thinking?: { type: "adaptive" | "between_tools" } } {
  if (model.includes("haiku")) return {};
  if (think) return { thinking: { type: "adaptive" } };
  return model.includes("sonnet") ? { thinking: { type: "between_tools" } } : {};
}

// labels the model wrote slightly differently ("Reach", "United States", "not required"): map each one onto the
// allowed value it clearly means. anything that doesn't clearly match is left alone and still fails.
const SYNONYMS: Record<string, string> = {
  usa: "us", "united_states": "us", "united_states_of_america": "us", america: "us",
  united_kingdom: "uk", england: "uk", scotland: "uk", wales: "uk", britain: "uk", great_britain: "uk",
  australia: "australia_nz", new_zealand: "australia_nz", oceania: "australia_nz",
  mena: "middle_east", gulf: "middle_east", south_america: "latin_america", central_america: "latin_america", mexico: "latin_america",
  stretch: "reach", ambitious: "reach", likely: "safety", safe: "safety", match: "target",
};
const norm = (v: string) => v.trim().toLowerCase().replace(/[\s-]+/g, "_");
// fields where a cautious value beats throwing the whole answer away (a program's research failed on its tier)
const SAFE_DEFAULT: Record<string, string> = { tier: "unknown", intl_eligible: "unknown", full_funding_realistic: "unknown" };

export function repairEnums(json: unknown, issues: readonly { code: string; path: PropertyKey[]; values?: readonly unknown[] }[]): unknown {
  const copy = structuredClone(json) as Record<string, unknown>;
  for (const issue of issues) {
    if (issue.code !== "invalid_value" || !issue.values?.length) continue;
    const allowed = issue.values.filter((x): x is string => typeof x === "string");
    let parent: Record<string, unknown> | unknown[] = copy;
    for (const k of issue.path.slice(0, -1)) parent = (parent as Record<PropertyKey, unknown>)[k as string] as Record<string, unknown>;
    const key = issue.path[issue.path.length - 1] as string;
    const got = (parent as Record<string, unknown>)?.[key];
    if (typeof got !== "string") continue;
    const n = norm(got);
    // an answer naming an allowed value inside more words ("reach/target", "Reach (competitive)"): the first one named
    const named = allowed
      .map((a) => ({ a, at: n.search(new RegExp(`(^|_|/|\\b)${a}(_|/|\\b|$)`)) }))
      .filter((x) => x.at >= 0)
      .sort((x, y) => x.at - y.at)[0]?.a;
    const hit =
      allowed.find((a) => a === n) ??
      allowed.find((a) => SYNONYMS[n] === a) ??
      (allowed.filter((a) => n.startsWith(a) || a.startsWith(n)).length === 1 ? allowed.find((a) => n.startsWith(a) || a.startsWith(n)) : undefined) ??
      named ??
      // a region the list doesn't have ("turkey", "eurasia"): the school's country says which one it is
      (key === "region" ? [regionOfCountry(got), regionOfCountry(String((parent as Record<string, unknown>).country ?? ""))].find((r): r is string => !!r && allowed.includes(r)) : undefined) ??
      (allowed.includes(SAFE_DEFAULT[key]) ? SAFE_DEFAULT[key] : undefined);
    if (hit) (parent as Record<string, unknown>)[key] = hit;
  }
  return copy;
}
