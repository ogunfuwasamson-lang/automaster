// a number out of something, as a ring in the page's own colour
export function Ring({ value, of = 10, label, size = 76 }: { value: number | null; of?: number; label: string; size?: number }) {
  const r = 44, all = 2 * Math.PI * r, share = value === null ? 0 : Math.min(1, Math.max(0, value / of));
  return (
    <span role="img" aria-label={label} className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="10" stroke="var(--ring, var(--foreground))" strokeOpacity="0.16" />
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="10" stroke="var(--ring, var(--foreground))" strokeLinecap="round" strokeDasharray={`${all * share} ${all}`} />
      </svg>
      <span aria-hidden className="text-[28px] font-[700] tracking-[-0.03em] tabular">
        {value === null ? "?" : Math.round(value)}
      </span>
    </span>
  );
}
