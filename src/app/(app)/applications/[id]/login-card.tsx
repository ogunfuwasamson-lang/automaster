"use client";
import Link from "next/link";
import { Copy, Eye, KeyRound } from "lucide-react";

export type Login = { host: string; email: string; password: string; answers?: string[] };

// their login for this school's site, whoever made it: one quiet row until they ask to see it
export function LoginCard({ school, login, reveal, copy }: { school: string; login: Login | null; reveal: () => Promise<Login | null>; copy: (t: string, what: string) => void }) {
  return (
    <div className="rounded-[22px] bg-soft text-[15.5px] [--quiet:var(--surface)]">
      <div className="flex min-h-[60px] items-center justify-between gap-3 pl-5 pr-2.5">
        <span className="flex min-w-0 items-center gap-2.5">
          <KeyRound className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="truncate">
            <span className="font-semibold">Your {school} login</span>
            <span className="hidden text-muted sm:inline"> for signing in yourself</span>
          </span>
        </span>
        {!login && (
          <button type="button" onClick={() => void reveal()} className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-surface px-4 font-semibold hover:opacity-80">
            <Eye className="size-4" aria-hidden />
            Show
          </button>
        )}
      </div>
      {login ? (
        <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 border-t border-soft-line px-5 py-4">
          <dt className="text-muted">Site</dt>
          <dd className="truncate">{login.host}</dd>
          <dt className="text-muted">Email</dt>
          <dd className="flex items-center gap-2">
            <span className="truncate">{login.email}</span>
            <button onClick={() => copy(login.email, "Email")} className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface hover:text-foreground" aria-label="Copy email">
              <Copy className="size-3.5" />
            </button>
          </dd>
          <dt className="text-muted">Password</dt>
          <dd className="flex items-center gap-2">
            <code className="truncate rounded-lg bg-surface px-2 py-1">{login.password}</code>
            <button onClick={() => copy(login.password, "Password")} className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface hover:text-foreground" aria-label="Copy password">
              <Copy className="size-3.5" />
            </button>
          </dd>
          {login.answers?.length ? (
            <>
              <dt className="text-muted">Security answers</dt>
              <dd className="text-[14.5px] text-muted">
                If the site asked security questions, the agents answered them in order with <code className="rounded bg-surface px-1">{login.answers.join(", ")}</code>. They&apos;re made up, not about you.
              </dd>
            </>
          ) : null}
          <dd className="col-span-2 pt-1 text-[14.5px] text-muted">
            <Link href="/logins" className="mr-1 font-semibold text-brand hover:underline">
              All your logins.
            </Link>
            Keep it: you sign in with it for their answer. Change the password on the site once you&apos;ve sent your application, if you like.
          </dd>
        </dl>
      ) : null}
    </div>
  );
}
