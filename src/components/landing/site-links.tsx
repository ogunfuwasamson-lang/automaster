"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SITE_NAV } from "@/components/landing/site-nav";

// the header's row of links, the page you're on underlined
export function SiteLinks() {
  const path = usePathname() ?? "";
  return (
    <nav className="nav" aria-label="Main">
      {SITE_NAV.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

// the header itself. `over`: clear while it sits on the homepage's photo, white as soon as the page moves
export function HeaderBar({ over = false, children }: { over?: boolean; children: React.ReactNode }) {
  const [top, setTop] = useState(over);
  useEffect(() => {
    if (!over) return;
    const on = () => setTop(scrollY < 60);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, [over]);
  return <header className={`head${top ? " over" : ""}`}>{children}</header>;
}
