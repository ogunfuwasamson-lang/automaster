"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

// counts each page a visitor opens (api/public/visit, lib/visits): the path, the campaign tags in the address, and
// on the first page where they came from. Sent with sendBeacon, so it never holds up the page.
export function VisitBeacon() {
  const path = usePathname();
  const first = useRef(true);
  useEffect(() => {
    if (!path) return;
    const q = new URLSearchParams(window.location.search);
    const body: Record<string, string> = { p: path };
    for (const k of ["utm_source", "utm_medium", "utm_campaign"]) {
      const v = q.get(k);
      if (v) body[k] = v.slice(0, 80);
    }
    if (first.current) {
      if (document.referrer) body.r = document.referrer.slice(0, 500);
      first.current = false;
    }
    const data = JSON.stringify(body);
    try {
      if (navigator.sendBeacon?.("/api/public/visit", new Blob([data], { type: "application/json" }))) return;
    } catch {}
    fetch("/api/public/visit", { method: "POST", body: data, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
  }, [path]);
  return null;
}
