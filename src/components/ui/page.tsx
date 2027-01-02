import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { bigOf, type Thing } from "@/lib/look-art";

// the pieces every signed-in page is made of, in the home page's hand: big serif titles, soft grey or thin-lined panels
// with large corners, and no more words than it needs. lists are in components/ui/soft, and the top of a page about one
// school is components/ui/band

export function Back({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 pr-2 text-[15px] font-semibold text-muted hover:text-foreground">
      <ChevronLeft className="size-5" aria-hidden />
      {children}
    </Link>
  );
}

// the title, one line under it, what they can do, and the object the page is about
export function PageHeader({ title, description, actions, back, thing, className = "" }: { title: string; description?: ReactNode; actions?: ReactNode; back?: { href: string; label: string }; thing?: Thing; className?: string }) {
  return (
    <header className={`pb-5 lg:pb-7 ${className}`}>
      {back && <Back href={back.href}>{back.label}</Back>}
      <div className={`flex gap-x-6 gap-y-4 ${thing ? "items-center justify-between" : "flex-wrap items-end justify-between"}`}>
        <div className={`min-w-0 flex-1 ${thing ? "" : "basis-[210px]"}`}>
          <h1 className={`leading-[1.03] ${title.length > 30 ? "text-[32px] lg:text-[46px]" : "text-[38px] lg:text-[54px]"}`}>{title}</h1>
          {description ? <p className="mt-2 max-w-[58ch] text-pretty text-[16px] leading-[1.4] text-muted lg:mt-3 lg:text-[18px]">{description}</p> : null}
          {thing && actions ? <div className="mt-4 flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
        {thing ? <img src={bigOf(thing)} alt="" className="h-[92px] w-auto max-w-[116px] shrink-0 object-contain md:h-[136px] md:max-w-[200px] lg:mr-6 lg:h-[164px] lg:max-w-[240px]" /> : actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

export const h2Class = "text-[20px] font-[650] tracking-[-0.012em] lg:text-[22px]";

export function Section({ title, description, action, children, className = "", id, count }: { title: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; id?: string; count?: number }) {
  return (
    <section id={id} className={`scroll-mt-24 ${className}`}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className={h2Class}>
          {title}
          {count !== undefined && <span className="ml-1.5 font-medium text-muted tabular">{count}</span>}
        </h2>
        {action}
      </div>
      {description ? <p className="mb-3 max-w-[66ch] text-pretty text-[15.5px] leading-[1.4] text-muted">{description}</p> : null}
      <div className="pt-1">{children}</div>
    </section>
  );
}

// white with a thin line round it
export function Card({ children, className = "", hover = false, id }: { children: ReactNode; className?: string; hover?: boolean; id?: string }) {
  return (
    <div id={id} className={`rounded-[26px] bg-surface shadow-[inset_0_0_0_1.5px_var(--line)] ${hover ? "transition-transform duration-200 hover:-translate-y-0.5" : ""} ${className}`}>
      {children}
    </div>
  );
}

const TINT = {
  plain: "bg-soft",
  signal: "bg-[color-mix(in_oklab,var(--signal)_9%,var(--background))]",
  go: "bg-[color-mix(in_oklab,var(--go)_9%,var(--background))]",
  stop: "bg-[color-mix(in_oklab,var(--stop)_8%,var(--background))]",
  accent: "bg-soft",
};
export function Panel({ children, className = "", tone = "plain", id }: { children: ReactNode; className?: string; id?: string; tone?: keyof typeof TINT }) {
  return (
    <div id={id} className={`rounded-[26px] [--quiet:var(--surface)] ${TINT[tone]} ${className}`}>
      {children}
    </div>
  );
}

// nothing here yet: what fills it, and the button that starts it
export function Empty({ title, body, action, thing }: { title: string; body?: ReactNode; action?: ReactNode; thing?: Thing }) {
  return (
    <div className="flex flex-col items-center rounded-[26px] bg-soft px-6 py-12 text-center [--quiet:var(--surface)] lg:py-16">
      {thing ? <img src={bigOf(thing)} alt="" className="mb-6 h-[120px] w-auto lg:h-[148px]" /> : null}
      <p className="max-w-[22ch] text-balance font-serif text-[28px] leading-[1.08] lg:text-[36px]">{title}</p>
      {body ? <p className="mx-auto mt-2.5 max-w-[46ch] text-pretty text-[16px] leading-[1.4] text-muted">{body}</p> : null}
      {action ? <div className="mt-6 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function Notice({ tone = "signal", children, className = "" }: { tone?: "signal" | "stop" | "go" | "plain" | "accent"; children: ReactNode; className?: string }) {
  return <div className={`rounded-[20px] px-4 py-3.5 text-[15.5px] leading-[1.4] [--quiet:var(--surface)] ${TINT[tone]} ${className}`}>{children}</div>;
}
