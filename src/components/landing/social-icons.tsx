import { MessageCircle } from "lucide-react";
import { CHANNELS } from "@/lib/site";

// the social channels as round icon links (footer, phone menu). brand marks drawn inline: the icon set has none
const LINKEDIN = (
  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z" />
    <rect x="2" y="9" width="4" height="12" />
    <circle cx="4" cy="4" r="2" />
  </svg>
);
const FACEBOOK = (
  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);
const TIKTOK = (
  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M9 12a4 4 0 1 0 4 4V2a5 5 0 0 0 5 5" />
  </svg>
);
const XMARK = (
  <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden>
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const LINKS = [
  { name: "WhatsApp", href: CHANNELS.whatsapp, icon: <MessageCircle className="size-[17px]" aria-hidden /> },
  { name: "LinkedIn", href: CHANNELS.linkedin, icon: LINKEDIN },
  { name: "Facebook", href: CHANNELS.facebook, icon: FACEBOOK },
  { name: "TikTok", href: CHANNELS.tiktok, icon: TIKTOK },
  { name: "X", href: CHANNELS.x, icon: XMARK },
];

export function SocialLinks({ className = "" }: { className?: string }) {
  return (
    <div className={`flex gap-2 ${className}`}>
      {LINKS.map((l) => (
        <a
          key={l.name}
          href={l.href}
          target="_blank"
          rel="noopener me"
          aria-label={`Ivyward on ${l.name}`}
          className="grid size-11 place-items-center rounded-full border border-line text-neutral-600 transition-colors hover:border-neutral-400 hover:text-foreground dark:text-neutral-300"
        >
          {l.icon}
        </a>
      ))}
    </div>
  );
}
