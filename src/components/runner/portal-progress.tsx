import { Check, Pause } from "lucide-react";
import type { Stage } from "@/lib/portal-progress";

// how the step happening now is drawn: ink while the agents work, signal when it's the applicant's, a dashed pause
export type ProgressTone = "ink" | "signal" | "paused";

// the agents' way through one school's application, as a line of stops: done (green, ticked), the one happening now
// (ringed, with a short caption under it), still to come. a phone gets thin bars and the step in words.
export function PortalProgress({ stages, compact = false, tone = "ink", caption = null }: { stages: Stage[]; compact?: boolean; tone?: ProgressTone; caption?: string | null }) {
  const now = stages.find((s) => s.state === "now");
  const done = stages.filter((s) => s.state === "done").length;
  const n = stages.length;
  const label = `Progress on the application: ${done} of ${n} done${now ? `, now: ${now.label}` : ""}`;
  const bar = (s: Stage) =>
    s.state === "done" ? "bg-go" : s.state === "now" ? (tone === "signal" ? "bg-signal" : tone === "paused" ? "bg-neutral-400 dark:bg-neutral-600" : "bg-ink") : "bg-neutral-200 dark:bg-neutral-800";
  const cols = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };

  if (compact)
    return (
      <ol className="grid gap-1" style={cols} aria-label={label}>
        {stages.map((s) => (
          <li key={s.key} className={`h-1.5 rounded-full ${bar(s)}`} />
        ))}
      </ol>
    );

  // the green line runs from the first stop to the first one not done
  const lead = stages.findIndex((s) => s.state !== "done");
  const reach = ((lead < 0 ? n - 1 : lead) / n) * 100;
  const inset = `${50 / n}%`;
  return (
    <div>
      <div className="sm:hidden">
        <ol className="grid gap-1" style={cols} aria-label={label}>
          {stages.map((s) => (
            <li key={s.key} aria-current={s.state === "now" ? "step" : undefined} className={`h-1.5 rounded-full ${bar(s)}`} />
          ))}
        </ol>
        {now ? (
          <p className="mt-2 text-[13px] leading-snug text-muted">
            Step {stages.indexOf(now) + 1} of {n}: <span className="font-medium text-foreground">{now.label}</span>
            {caption ? (
              <>
                , <span className={tone === "signal" ? "font-medium text-signal" : ""}>{caption.charAt(0).toLowerCase() + caption.slice(1)}</span>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
      <div className="relative hidden sm:block">
        <div aria-hidden className="absolute top-[11px] h-0.5 rounded-full bg-line" style={{ left: inset, right: inset }} />
        <div aria-hidden className="absolute top-[11px] h-0.5 rounded-full bg-go" style={{ left: inset, width: `${reach}%` }} />
        <ol className="relative grid" style={cols} aria-label={label}>
          {stages.map((s) => (
            <li key={s.key} aria-current={s.state === "now" ? "step" : undefined} className="flex min-w-0 flex-col items-center gap-2 px-1 text-center">
              <Stop state={s.state} tone={tone} />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className={`text-[12.5px] leading-4 ${s.state === "now" ? "font-semibold text-foreground" : s.state === "done" ? "text-foreground" : "text-muted"}`}>{s.label}</span>
                {s.state === "now" && (caption || s.detail) ? (
                  <span className={`text-xs leading-4 ${tone === "signal" ? "font-medium text-signal" : "text-muted"}`}>{caption ?? s.detail}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Stop({ state, tone }: { state: Stage["state"]; tone: ProgressTone }) {
  if (state === "done")
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-go text-white">
        <Check className="size-3.5" strokeWidth={3} aria-hidden />
      </span>
    );
  if (state === "next")
    return (
      <span className="grid size-6 shrink-0 place-items-center">
        <span className="size-2.5 rounded-full bg-neutral-300 ring-[3px] ring-surface dark:bg-neutral-700" />
      </span>
    );
  if (tone === "paused")
    return (
      <span className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-dashed border-neutral-400 bg-surface text-muted dark:border-neutral-500">
        <Pause className="size-2.5" fill="currentColor" strokeWidth={0} aria-hidden />
      </span>
    );
  return (
    <span
      className={`grid size-6 shrink-0 place-items-center rounded-full border-2 bg-surface ${
        tone === "signal" ? "border-signal shadow-[0_0_0_4px_color-mix(in_oklab,var(--signal)_14%,transparent)]" : "border-ink shadow-[0_0_0_4px_color-mix(in_oklab,var(--ink)_8%,transparent)]"
      }`}
    >
      <span className={`size-2 rounded-full ${tone === "signal" ? "bg-signal" : "bg-ink"}`} />
    </span>
  );
}
