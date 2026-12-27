"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AwardCalendar, Chips, type Award } from "@/components/site/home-live";

// the library's lists: scholarships by month, guides by topic, universities by country, programmes closing next. every
// link is in the page before any script runs, so search engines see all of it; the filters only hide

const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);

// a guide's or university's breadcrumb links here with its topic or country after the # (/guides#visas): open on it
function useHashChoice(options: string[], pick: (x: string) => void) {
  const box = useRef<HTMLDivElement>(null);
  const go = useRef(() => {});
  go.current = () => {
    const want = decodeURIComponent(location.hash.slice(1));
    const hit = want && options.find((o) => o.toLowerCase().replace(/\s+/g, "-") === want);
    if (!hit) return;
    pick(hit);
    box.current?.scrollIntoView();
  };
  useEffect(() => {
    const on = () => go.current();
    on();
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return box;
}

export function AwardFinder({ months, now, awards }: { months: string[]; now: number; awards: Award[] }) {
  const [level, setLevel] = useState<"all" | "Bachelor" | "Master" | "PhD">("all");
  const [where, setWhere] = useState("Any country");
  const list = awards.filter((a) => (level === "all" || a.levels.some((l) => l.includes(level))) && (where === "Any country" || a.country === where)).sort((a, b) => (a.bars[0]?.from ?? 13) - (b.bars[0]?.from ?? 13) || (a.bars[0]?.to ?? 13) - (b.bars[0]?.to ?? 13));
  return (
    <>
      <div className="filters" style={{ margin: "28px 0 22px" }}>
        <Chips label="Level" items={[["all", "Any level"], ["Bachelor", "Bachelor’s"], ["Master", "Master’s"], ["PhD", "PhD"]]} on={level} pick={setLevel} />
        <label className="field inline" htmlFor="sc-where">
          Study in
          <select id="sc-where" value={where} onChange={(e) => setWhere(e.target.value)}>
            {["Any country", ...new Set(awards.map((a) => a.country).sort())].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="small" role="status" style={{ marginBottom: 12, color: "#27343f" }}>
        {list.length ? `${list.length} scholarship${list.length === 1 ? "" : "s"}` : "None match both. Try any level."}
      </p>
      <AwardCalendar months={months} now={now} list={list} />
    </>
  );
}

export type GuideRow = { slug: string; title: string; text: string; topic: string };
const FIRST = 24;

export function GuideIndex({ guides, topics }: { guides: GuideRow[]; topics: string[] }) {
  const [topic, setTopic] = useState("all");
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const box = useHashChoice(topics, setTopic);
  const w = words(q);
  const match = guides.filter((g) => (topic === "all" || g.topic === topic) && w.every((x) => `${g.title} ${g.text}`.toLowerCase().includes(x)));
  const cut = topic === "all" && !w.length && !all;
  const show = new Set((cut ? match.slice(0, FIRST) : match).map((g) => g.slug));
  return (
    <div ref={box} style={{ scrollMarginTop: 110 }}>
      <div className="filters">
        <Chips label="Topic" items={[["all", "Everything"], ...topics.map((t): [string, string] => [t, t])]} on={topic} pick={setTopic} />
        <label className="field inline" htmlFor="gd-q">
          Search
          <input id="gd-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “Ethiopia” or “IELTS”" autoComplete="off" />
        </label>
      </div>
      <p className="small" role="status" style={{ marginBottom: 12 }}>
        {match.length ? `${match.length} guide${match.length === 1 ? "" : "s"}` : "No guide matches that. Try a country, a scholarship or a test."}
      </p>
      <ul className="index">
        {guides.map((g) => (
          <li key={g.slug} hidden={!show.has(g.slug)}>
            <Link href={`/guides/${g.slug}`} prefetch={false}>
              {g.title}
            </Link>
          </li>
        ))}
      </ul>
      {cut && (
        <p style={{ marginTop: 26 }}>
          <button className="btn" type="button" onClick={() => setAll(true)}>
            Show all {guides.length}
          </button>
        </p>
      )}
    </div>
  );
}

export type SchoolRow = { slug: string; name: string; short: string; city: string; country: string; fee: string | null; photo: string | null };

export function SchoolGrid({ list, shown }: { list: SchoolRow[]; shown?: Set<string> }) {
  const pics = list.filter((u) => u.photo);
  const plain = list.filter((u) => !u.photo);
  const off = (u: SchoolRow) => !!shown && !shown.has(u.slug);
  return (
    <>
      {pics.length > 0 && (
        <div className="schools">
          {pics.map((u) => (
            <Link key={u.slug} href={`/universities/${u.slug}`} hidden={off(u)}>
              <div className="arch">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/site/img/${u.photo}.webp`} alt={u.name} loading="lazy" />
              </div>
              <h3>{u.name}</h3>
              <p className="small">
                {u.city}
                {u.fee ? `. ${u.fee}` : ""}
              </p>
            </Link>
          ))}
        </div>
      )}
      {plain.length > 0 && (
        <ul className="rows" style={{ marginTop: pics.length ? 44 : 0 }}>
          {plain.map((u) => (
            <li key={u.slug} hidden={off(u)}>
              <Link className="r" href={`/universities/${u.slug}`}>
                <span className="n">
                  {u.name}
                  <small>{u.city}</small>
                </span>
                <span>{u.fee ?? ""}</span>
                <span className="small">How to apply</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function SchoolIndex({ list }: { list: SchoolRow[] }) {
  const [country, setCountry] = useState("all");
  const [q, setQ] = useState("");
  const countries = [...new Set(list.map((u) => u.country))];
  const box = useHashChoice(countries, setCountry);
  const w = words(q);
  const match = list.filter((u) => (country === "all" || u.country === country) && w.every((x) => `${u.name} ${u.short} ${u.city} ${u.country}`.toLowerCase().includes(x)));
  return (
    <div ref={box} style={{ scrollMarginTop: 110 }}>
      <div className="filters">
        <Chips label="Country" items={[["all", "Every country"], ...countries.map((c): [string, string] => [c, c])]} on={country} pick={setCountry} />
        <label className="field inline" htmlFor="un-q">
          Search
          <input id="un-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="University or city" autoComplete="off" />
        </label>
      </div>
      <p className="small" role="status" style={{ marginBottom: 18 }}>
        {match.length ? `${match.length} universit${match.length === 1 ? "y" : "ies"}` : "No university here matches that. Try a city or a country."}
      </p>
      <SchoolGrid list={list} shown={new Set(match.map((u) => u.slug))} />
    </div>
  );
}

export type ClosingRow = { id: string; name: string; school: string; country: string; level: string; closes: string; soon: boolean; url: string };

export function ClosingNext({ rows }: { rows: ClosingRow[] }) {
  const [country, setCountry] = useState("Any country");
  const [level, setLevel] = useState("Any level");
  const pick = (k: "country" | "level") => [...new Set(rows.map((r) => r[k]))].filter(Boolean).sort();
  const list = rows.filter((r) => (country === "Any country" || r.country === country) && (level === "Any level" || r.level === level));
  return (
    <>
      <div className="filters">
        <label className="field inline" htmlFor="pr-country">
          Country
          <select id="pr-country" value={country} onChange={(e) => setCountry(e.target.value)}>
            {["Any country", ...pick("country")].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="field inline" htmlFor="pr-level">
          Level
          <select id="pr-level" value={level} onChange={(e) => setLevel(e.target.value)}>
            {["Any level", ...pick("level")].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <ul className="rows four">
        {list.slice(0, 12).map((r) => (
          <li key={r.id}>
            <a className="r" href={r.url} target="_blank" rel="noopener noreferrer">
              <span className="n">
                {r.name}
                <small>{r.school}</small>
              </span>
              <span>{r.country}</span>
              <span>{r.level}</span>
              <span className={`tag ${r.soon ? "you" : "ok"}`}>Closes {r.closes}</span>
            </a>
          </li>
        ))}
      </ul>
      {!list.length && <p>None of the next to close match both. Search above looks through every programme.</p>}
    </>
  );
}
