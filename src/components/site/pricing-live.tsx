"use client";
import Link from "next/link";
import { useState } from "react";
import { SIGNUP } from "@/components/site/bits";
import { receiptFor } from "@/lib/site-tools";
import type { Pricing } from "@/lib/geo-pricing";

const SLIDES = [
  { key: "apps", label: "Applications", min: 1, max: 15, start: 4 },
  { key: "checks", label: "Programmes and scholarships checked", min: 0, max: 60, start: 20 },
  { key: "requests", label: "Funding requests", min: 0, max: 20, start: 3 },
] as const;

// what a season would come to, as a receipt, in the visitor's own currency to start with
export function PriceReceipt({ places, here, mark }: { places: { name: string; pricing: Pricing }[]; here: string; mark: React.ReactNode }) {
  const [where, setWhere] = useState(here);
  const [want, setWant] = useState<Record<"apps" | "checks" | "requests", number>>({ apps: 4, checks: 20, requests: 3 });
  const place = places.find((p) => p.name === where) ?? places[0];
  const { lines, note } = receiptFor(place.pricing, want);
  return (
    <section className="blush till">
      <div className="wrap">
        <div>
          <h1>Start free. Pay when you apply to more.</h1>
          <p className="lead" style={{ marginTop: 20, color: "#4d3640" }}>
            Set your country and your plans. The receipt shows what it would come to.
          </p>
          <div className="till-in">
            <label className="field" htmlFor="c-where">
              Where are you?
              <select id="c-where" value={place.name} onChange={(e) => setWhere(e.target.value)}>
                {places.map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
              </select>
            </label>
            {SLIDES.map((s) => (
              <div key={s.key} className="slide">
                <label htmlFor={`c-${s.key}`}>
                  <span>{s.label}</span>
                  <output htmlFor={`c-${s.key}`}>{want[s.key]}</output>
                </label>
                <input type="range" id={`c-${s.key}`} min={s.min} max={s.max} value={want[s.key]} onChange={(e) => setWant({ ...want, [s.key]: Number(e.target.value) })} style={{ ["--at" as string]: `${((want[s.key] - s.min) / (s.max - s.min)) * 100}%` }} />
              </div>
            ))}
          </div>
          <p style={{ marginTop: 26 }}>
            <Link className="btn" href={SIGNUP}>
              Start free
            </Link>
          </p>
        </div>
        <div className="receipt" aria-live="polite">
          <p className="h">
            {mark}
            Ivyward
          </p>
          <ul>
            {lines.map((l) => (
              <li key={l.label} className={l.tone}>
                <span>{l.label}</span>
                <b>{l.value}</b>
              </li>
            ))}
          </ul>
          <p className="small">{note}</p>
        </div>
      </div>
    </section>
  );
}
