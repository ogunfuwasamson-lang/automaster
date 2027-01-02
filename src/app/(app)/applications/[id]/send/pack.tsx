"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, ChevronDown, Copy, Download } from "lucide-react";
import type { PackCard, PackPart, PackRow } from "@/lib/send-pack";
import { Button, buttonClass } from "@/components/ui/button";
import { h2Class, Panel } from "@/components/ui/page";
import { softClass } from "@/components/ui/soft";
import { Clamp } from "@/components/ui/clamp";
import { LoginCard, type Login } from "../login-card";

type Essay = { id: string; title: string; prompt: string | null; text: string; limit: number | null; words: number; letters: number };
type File = { key: string; label: string; filename: string; href: string; essay: boolean };
const listed = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0]);
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// what they've copied so far, so they find their place when they come back from the school's tab. only on this device
function useTicks(key: string) {
  const [done, setDone] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      setDone(new Set(JSON.parse(localStorage.getItem(key) ?? "[]") as string[]));
    } catch {
      /* private mode */
    }
  }, [key]);
  const tick = (k: string) =>
    setDone((was) => {
      const now = new Set(was).add(k);
      try {
        localStorage.setItem(key, JSON.stringify([...now]));
      } catch {
        /* private mode */
      }
      return now;
    });
  return { done, tick };
}

export function Pack({ id, school, hasLogin, theirs, parts, essays, files, absent, fee }: { id: string; school: string; hasLogin: boolean; theirs: boolean; parts: PackPart[]; essays: Essay[]; files: File[]; absent: string[]; fee: string | null }) {
  const router = useRouter();
  const { done, tick } = useTicks(`iv_pack_${id}`);
  const [login, setLogin] = useState<Login | null>(null);
  const [busy, setBusy] = useState(false);

  async function copy(text: string, key: string) {
    if (await navigator.clipboard.writeText(text).then(() => true, () => false)) {
      tick(key);
      toast.success("Copied");
    } else toast.error("Your browser didn't allow it. Select the words and copy them");
  }
  async function reveal() {
    const r = await fetch(`/api/applications/${id}/login`, { method: "POST" }).catch(() => null);
    const j = r?.ok ? ((await r.json()) as Login) : null;
    if (j) setLogin(j);
    else toast.error("Couldn't open the login. Try again");
    return j;
  }
  async function sent() {
    setBusy(true);
    const r = await fetch(`/api/applications/${id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "mark_submitted" }) }).catch(() => null);
    const j = r ? ((await r.json().catch(() => ({}))) as { error?: string }) : {};
    setBusy(false);
    if (!r?.ok) return void toast.error(sentence(j.error ?? "Couldn't save that. Try again"));
    toast.success("Sent. Your agents watch for the answer");
    router.push(`/applications/${id}`);
    router.refresh();
  }

  const sections = [
    { id: "signin", title: "Sign in" },
    ...parts.filter((x) => x.id !== "more").map((x) => ({ id: x.id, title: x.title })),
    ...(essays.length ? [{ id: "essays", title: "Your essays" }] : []),
    ...(files.some((f) => !f.essay) || absent.length ? [{ id: "files", title: "Your files" }] : []),
    ...(parts.some((x) => x.id === "more") ? [{ id: "more", title: "If they ask" }] : []),
    { id: "before", title: "Before you press Submit" },
  ];
  const part = (x: PackPart) => <Part key={x.id} part={x} done={done} copy={copy} />;

  return (
    <div className="lg:grid lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-x-14">
      <nav aria-label="On this page" className="hidden lg:block">
        <ol className="sticky top-24 space-y-0.5">
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="flex min-h-10 items-center rounded-full px-3.5 text-[16px] font-medium text-muted transition-colors hover:bg-soft hover:text-foreground">
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="min-w-0 space-y-10">
        <section id="signin" aria-labelledby="signin-h" className="scroll-mt-24">
          <h2 id="signin-h" className={h2Class}>
            Sign in
          </h2>
          <p className="mb-3 mt-1 max-w-[62ch] text-[16px] leading-[1.45] text-muted">
            {theirs ? "With the account you made." : hasLogin ? "Your agents made an account there. Sign in with it, or make one of your own if it doesn't work." : "Make an account on their site with your own email. Write the password down: you need it again for their answer."}
          </p>
          {hasLogin && <LoginCard school={school} login={login} reveal={reveal} copy={(t, what) => void copy(t, `login:${what}`)} />}
        </section>

        {parts.filter((x) => x.id !== "more").map(part)}

        {essays.length > 0 && (
          <section id="essays" aria-labelledby="essays-h" className="scroll-mt-24">
            <h2 id="essays-h" className={h2Class}>
              Your essays
            </h2>
            <p className="mb-3 mt-1 text-[16px] leading-[1.45] text-muted">As you signed them.</p>
            <div className="space-y-4">
              {essays.map((e) => (
                <div key={e.id} className={`${softClass} p-5 md:p-6`}>
                  <h3 className="font-serif text-[23px] leading-[1.15]">{e.title}</h3>
                  {e.prompt && (
                    <div className="mt-1.5 max-w-[62ch] text-[15.5px] leading-[1.4] text-muted">
                      <Clamp lines={2}>{e.prompt}</Clamp>
                    </div>
                  )}
                  <p className="mt-3 text-[16px] tabular">
                    {e.words.toLocaleString("en-GB")} words, {e.letters.toLocaleString("en-GB")} letters and spaces.{e.limit ? ` They allow ${e.limit.toLocaleString("en-GB")} words.` : ""}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button onClick={() => void copy(e.text, `essay:${e.id}`)}>
                      {done.has(`essay:${e.id}`) ? <Check className="size-[18px]" aria-hidden /> : <Copy className="size-[18px]" aria-hidden />}
                      {done.has(`essay:${e.id}`) ? "Copy it again" : "Copy the essay"}
                    </Button>
                    <a href={`/api/applications/${id}/files?artifact=${e.id}`} className={buttonClass("secondary", "md")} download>
                      <Download className="size-[18px]" aria-hidden />
                      Get it as a PDF
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {(files.some((f) => !f.essay) || absent.length > 0) && (
          <section id="files" aria-labelledby="files-h" className="scroll-mt-24">
            <h2 id="files-h" className={h2Class}>
              Your files
            </h2>
            <p className="mb-3 mt-1 max-w-[62ch] text-[16px] leading-[1.45] text-muted">Many forms only take a PDF, and not a large one. The small one is under 2 MB.</p>
            <ul className={`${softClass} px-5 empty:hidden`}>
              {files
                .filter((f) => !f.essay)
                .map((f, n) => (
                  <li key={f.key} className={`flex flex-wrap items-center justify-between gap-x-5 gap-y-3 py-4 ${n ? "border-t border-soft-line" : ""}`}>
                    <span className="min-w-0 flex-1 basis-[200px]">
                      <span className="block text-[16.5px] font-semibold">{sentence(f.label.replace("resume / CV", "CV"))}</span>
                      <span className="block truncate text-[15px] text-muted">{f.filename}</span>
                    </span>
                    <span className="flex flex-wrap gap-2">
                      <a href={`${f.href}&pdf=1&max=2000000`} className={buttonClass("secondary", "md")} download>
                        <Download className="size-[18px]" aria-hidden />
                        Small PDF
                      </a>
                      <a href={f.href} className={buttonClass("secondary", "md")} download>
                        As you added it
                      </a>
                    </span>
                  </li>
                ))}
            </ul>
            {absent.length > 0 && (
              <p className="mt-3 text-[16px] leading-[1.45]">
                Not here yet: {listed(absent)}.{" "}
                <Link href="/documents" className="font-semibold underline decoration-current/30 underline-offset-4 hover:decoration-current">
                  Add {absent.length === 1 ? "it" : "them"} in Documents
                </Link>
              </p>
            )}
          </section>
        )}

        {parts.filter((x) => x.id === "more").map(part)}

        <section id="before" aria-labelledby="before-h" className="scroll-mt-24">
          <h2 id="before-h" className={h2Class}>
            Before you press Submit
          </h2>
          <ul className={`${softClass} mt-3 px-5 text-[16px] leading-[1.45] [&>li+li]:border-t [&>li+li]:border-soft-line [&>li]:py-4`}>
            {fee && <li>{fee}</li>}
            <li>Have your passport beside you. We never keep its number.</li>
            <li>Read their summary page from top to bottom, and check your name and date of birth against your passport.</li>
            <li>Keep their confirmation: the email, or a photo of the last page.</li>
          </ul>
          <Panel className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 p-5 md:p-6" tone="go">
            <div className="min-w-0 flex-1 basis-[240px]">
              <p className="font-serif text-[25px] leading-[1.1]">Sent it?</p>
              <p className="mt-1 text-[16px] leading-[1.4] text-muted">Tell your agents, so they stop on the form and watch for the answer.</p>
            </div>
            <Button size="lg" disabled={busy} onClick={() => void sent()} className="max-md:w-full">
              {busy ? "Saving…" : "I've sent it"}
            </Button>
          </Panel>
        </section>
      </div>
    </div>
  );
}

// one part of the form. the ones few forms ask for stay folded
function Part({ part, done, copy }: { part: PackPart; done: Set<string>; copy: (text: string, key: string) => void }) {
  return (
    <section id={part.id} aria-labelledby={`${part.id}-h`} className="scroll-mt-24">
      <h2 id={`${part.id}-h`} className={h2Class}>
        {part.title}
      </h2>
      {part.note && <p className="mt-1 max-w-[62ch] text-[16px] leading-[1.45] text-muted">{part.note}</p>}
      <div className="mt-3 space-y-3">
        {part.cards.map((c) =>
          part.id === "more" ? (
            <details key={c.key} className={`${softClass} group px-5`}>
              <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-4 text-[16.5px] font-semibold [&::-webkit-details-marker]:hidden">
                {c.title}
                <ChevronDown className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <Rows card={c} done={done} copy={copy} />
            </details>
          ) : (
            <div key={c.key} className={`${softClass} overflow-hidden px-5`}>
              <Rows card={c} done={done} copy={copy} />
            </div>
          ),
        )}
      </div>
    </section>
  );
}

const Rows = ({ card, done, copy }: { card: PackCard; done: Set<string>; copy: (text: string, key: string) => void }) => (
  // two beside each other on a computer, read across like a form. the line above the first ones lies under the card's edge
  <ul aria-label={card.title ?? undefined} className="-mt-px lg:grid lg:grid-cols-2 lg:gap-x-10">
    {card.rows.map((r) => (
      <li key={r.key} className={`border-t border-soft-line ${r.value.length > 44 || r.label.length > 44 ? "lg:col-span-2" : ""}`}>
        <Row row={r} done={done.has(r.key)} onCopy={() => copy(r.value, r.key)} />
      </li>
    ))}
  </ul>
);

// the whole line copies: a small icon is hard to hit on a phone, with the school's tab beside this one
const Row = ({ row, done, onCopy }: { row: PackRow; done: boolean; onCopy: () => void }) => (
  <button type="button" onClick={onCopy} aria-label={`Copy ${row.label}: ${row.value.slice(0, 80)}`} className="group/row flex min-h-[64px] w-full items-center gap-4 py-3 text-left">
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] leading-[1.3] text-muted">{row.label}</span>
      <span className={`mt-0.5 block whitespace-pre-line leading-[1.35] [overflow-wrap:anywhere] ${row.value.length > 90 ? "text-[16px]" : "text-[17px] font-semibold"}`}>{row.value}</span>
    </span>
    <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors ${done ? "bg-go text-white dark:text-neutral-950" : "bg-surface text-muted group-hover/row:text-foreground"}`}>
      {done ? <Check className="size-5" strokeWidth={2.6} /> : <Copy className="size-[18px]" />}
    </span>
  </button>
);
