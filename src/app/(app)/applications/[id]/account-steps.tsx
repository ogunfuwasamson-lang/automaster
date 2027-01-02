"use client";
import { Copy, ExternalLink, Eye } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import type { Login } from "./login-card";

// the account the applicant creates themselves: where, and exactly which email and password, with copy buttons
export function AccountSteps({ school, signupUrl, email, login, reveal, copy, hasLogin, under }: { school: string; signupUrl: string | null; email: string | null; login: Login | null; reveal: () => Promise<Login | null>; copy: (t: string, what: string) => void; hasLogin: boolean; under?: ReactNode }) {
  const num = (n: number) => <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface text-[14.5px] font-semibold text-signal">{n}</span>;
  return (
    <ol className="-mt-1 divide-y divide-signal/20">
      <li className="flex flex-wrap items-center gap-3 pb-3">
        {num(1)}
        <span className="min-w-0 flex-1 basis-52 text-[16px] font-semibold">Open {school}&apos;s sign-up page</span>
        {signupUrl ? (
          <ButtonLink href={signupUrl} external variant="secondary" className="max-sm:ml-10">
            Open sign-up page <ExternalLink className="size-3.5" aria-hidden />
          </ButtonLink>
        ) : null}
      </li>
      <li className="flex gap-3 py-3">
        {num(2)}
        <div className="min-w-0 flex-1 space-y-2">
          <span className="block text-[16px] font-semibold">Use this email</span>
          {/* the email isn't a secret: shown as it is */}
          <CopyRow value={login?.email ?? email} hidden={!login && !email} onShow={reveal} onCopy={(v) => copy(v, "Email")} label="email" disabled={!hasLogin} />
        </div>
      </li>
      <li className="flex gap-3 pt-3">
        {num(3)}
        <div className="min-w-0 flex-1 space-y-2">
          <span className="block text-[16px] font-semibold">And this password</span>
          <CopyRow value={login?.password ?? null} hidden={!login} onShow={reveal} onCopy={(v) => copy(v, "Password")} label="password" mono disabled={!hasLogin} />
          {under ?? <span className="block text-[15px] text-muted">Made one before with another password? Change it on {school}&apos;s site to this one.</span>}
        </div>
      </li>
    </ol>
  );
}

function CopyRow({ value, hidden, onShow, onCopy, label, mono = false, disabled = false }: { value: string | null; hidden: boolean; onShow: () => Promise<Login | null>; onCopy: (v: string) => void; label: string; mono?: boolean; disabled?: boolean }) {
  if (disabled) return <span className="block text-[15px] text-muted">Shown here once the agents have made it. Refresh in a minute.</span>;
  return (
    <span className="flex h-[52px] items-center gap-1.5 rounded-2xl bg-[var(--quiet)] pl-4 pr-1.5">
      <span className={`min-w-0 flex-1 truncate text-[15px] ${mono ? "font-mono tracking-wide" : ""}`}>{hidden ? "••••••••••••" : value}</span>
      {hidden ? (
        <button type="button" onClick={() => void onShow()} className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold hover:bg-soft">
          <Eye className="size-3.5" aria-hidden />
          Show
        </button>
      ) : null}
      <button
        type="button"
        onClick={async () => {
          const v = value ?? (label === "email" ? (await onShow())?.email : (await onShow())?.password);
          if (v) onCopy(v);
        }}
        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-soft px-3.5 text-[15px] font-semibold hover:bg-soft-line/70"
        aria-label={`Copy ${label}`}
      >
        <Copy className="size-3.5" aria-hidden />
        Copy
      </button>
    </span>
  );
}
