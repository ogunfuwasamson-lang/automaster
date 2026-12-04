import "server-only";
import { admin } from "@/lib/supabase/admin";
import { DEFAULT_SWITCHES, parseSwitches, type MoveSwitches } from "@/lib/move-switch-rules";

export type { MoveSwitches, SwitchId } from "@/lib/move-switch-rules";
export { SWITCHES } from "@/lib/move-switch-rules";

// the operator's on/off switch for each part of the work after an admission (admin console, System tab), kept in
// billing_settings so no schema change is needed. read often, so cached for a minute
const KEY = "move_switches";
let cached: { at: number; v: MoveSwitches } | null = null;

export async function moveSwitches(fresh = false): Promise<MoveSwitches> {
  if (!fresh && cached && Date.now() - cached.at < 60_000) return cached.v;
  const { data } = await admin().from("billing_settings").select("value").eq("key", KEY).maybeSingle();
  const v = data?.value ? parseSwitches(data.value) : DEFAULT_SWITCHES;
  cached = { at: Date.now(), v };
  return v;
}

export async function saveMoveSwitches(raw: unknown): Promise<MoveSwitches> {
  const v = parseSwitches(raw);
  await admin().from("billing_settings").upsert({ key: KEY, value: JSON.stringify(v) });
  cached = { at: Date.now(), v };
  return v;
}

export async function moveOn(id: keyof MoveSwitches): Promise<boolean> {
  return (await moveSwitches().catch(() => DEFAULT_SWITCHES))[id];
}
