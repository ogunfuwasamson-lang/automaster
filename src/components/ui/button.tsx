import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "accent" | "signal" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-[background-color,color,opacity,transform] duration-150 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45";
const variants: Record<Variant, string> = {
  // ink: the default action
  primary: "bg-ink text-on-ink hover:opacity-90",
  // the one action a page is about: ink, like primary
  accent: "bg-ink text-on-ink hover:opacity-90",
  // warm: an action that unblocks the applicant's agents
  signal: "bg-signal text-white hover:opacity-90 dark:text-neutral-950",
  secondary: "bg-[var(--quiet)] text-foreground hover:bg-[color-mix(in_srgb,var(--foreground)_7%,var(--quiet))]",
  ghost: "text-muted hover:bg-[var(--quiet)] hover:text-foreground",
  danger: "bg-stop/10 text-stop hover:bg-stop/16",
};
const sizes: Record<Size, string> = {
  sm: "min-h-9 px-4 text-[14.5px]",
  md: "min-h-11 px-5 text-[15.5px]",
  lg: "min-h-[52px] px-7 text-[17px]",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

export function Button({ variant = "primary", size = "md", className = "", ...rest }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...rest} />;
}

export function ButtonLink({ href, variant = "primary", size = "md", className = "", children, external }: { href: string; variant?: Variant; size?: Size; className?: string; children: ReactNode; external?: boolean }) {
  if (external) return <a href={href} target="_blank" rel="noreferrer" className={buttonClass(variant, size, className)}>{children}</a>;
  // api routes do things when requested (start a gmail connection, set cookies, redirect to google): a plain link,
  // so next's <Link> never prefetches them as the button scrolls into view
  if (href.startsWith("/api/")) return <a href={href} className={buttonClass(variant, size, className)}>{children}</a>;
  return <Link href={href} className={buttonClass(variant, size, className)}>{children}</Link>;
}
