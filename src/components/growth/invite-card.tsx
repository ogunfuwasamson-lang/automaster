"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { chipClass } from "@/components/ui/chip";
import { softClass, ThingPic } from "@/components/ui/soft";
import { CREDITS } from "@/lib/credit-prices";

// the applicant's invite link (rules in lib/referrals): when a friend who joined through it finishes setup, you both
// get credits enough for one application (they don't expire); 4 such friends make a study group with a few more
export function InviteCard({ url, joined, finished, bonus, requests = 0, groupAt = 4 }: { url: string | null; joined: number; finished: number; bonus: number; requests?: number; groupAt?: number }) {
  const [copied, setCopied] = useState(false);
  const text = `I'm using Ivyward to apply to universities abroad: AI agents check programmes, draft essays, ask for fee waivers and fill in the application forms. Join with my link, finish setup, and we both get one application done free: ${url}`;
  const share = [
    { label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(text)}` },
    { label: "X", href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}` },
    { label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url ?? "")}` },
    { label: "Email", href: `mailto:?subject=${encodeURIComponent("Applying abroad? Try Ivyward")}&body=${encodeURIComponent(text)}` },
  ];
  return (
    <div className={`${softClass} p-5 md:p-7`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[21px] font-[650] leading-[1.2]">You both get {CREDITS.invite} credits</p>
          <p className="mt-1.5 max-w-[44ch] text-[16px] leading-[1.4] text-muted">That&apos;s one application each. They arrive when your friend finishes setting up, and they never run out.</p>
        </div>
        <ThingPic thing="gift" size={72} />
      </div>
      {url ? (
        <>
          <div className="mt-4 flex items-center gap-1.5 rounded-full bg-[var(--quiet)] p-1.5 pl-5">
            <input readOnly value={url.replace(/^https?:\/\//, "")} aria-label="Your invite link" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" onFocus={(e) => e.currentTarget.select()} />
            <Button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(url).catch(() => {});
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? <Check className="size-[18px]" aria-hidden /> : <Copy className="size-[18px]" aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {share.map((s) => (
              <a key={s.label} href={s.href} target="_blank" rel="noopener" className={chipClass(false)}>
                {s.label}
              </a>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-4 text-[16px] text-muted">Your link isn&apos;t ready yet. Look again in a moment.</p>
      )}
      <p className="mt-4 text-[15.5px] leading-[1.45] text-muted">
        {joined || finished ? `${joined} joined, ${finished} finished setting up. You've earned ${bonus} credits${requests ? ` and ${requests} free funding request${requests === 1 ? "" : "s"}` : ""}. ` : ""}
        Bring {groupAt} friends and each of you gets {CREDITS.group} more.
      </p>
    </div>
  );
}
