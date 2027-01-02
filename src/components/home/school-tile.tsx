// a school's initials on a small tile, for lists that don't draw its picture (the inbox, the application logins)
const initials = (s: string) =>
  s
    .replace(/\(.*?\)|university( of)?|the |school( of)?|college/gi, "")
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || s.slice(0, 2).toUpperCase();

export function SchoolTile({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  return (
    <span className={`grid shrink-0 place-items-center border border-line bg-background font-serif text-foreground ${size === "sm" ? "size-9 rounded-lg text-[13px]" : "size-11 rounded-xl text-[15px]"}`} aria-hidden>
      {initials(name)}
    </span>
  );
}
