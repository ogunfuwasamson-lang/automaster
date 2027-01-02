import { Clamp } from "@/components/ui/clamp";
import { bigOf } from "@/lib/look-art";

// the plan behind the essays, readable: headings, bullets and paragraphs instead of one wall of text
export function Brief({ text }: { text: string }) {
  const blocks: ({ kind: "h"; t: string } | { kind: "p"; t: string } | { kind: "ul"; items: string[] })[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      const last = blocks[blocks.length - 1];
      if (last?.kind === "ul") last.items.push(bullet[1]);
      else blocks.push({ kind: "ul", items: [bullet[1]] });
    } else if (/^#{1,4}\s/.test(line) || (line.length < 60 && /:$/.test(line))) {
      blocks.push({ kind: "h", t: line.replace(/^#+\s*/, "").replace(/:$/, "") });
    } else blocks.push({ kind: "p", t: line.replace(/\*\*/g, "") });
  }
  return (
    <div className="space-y-3 text-[16px] leading-[1.5]">
      {blocks.map((b, i) =>
        b.kind === "h" ? (
          <p key={i} className="pt-1 font-semibold">
            {b.t.replace(/\*\*/g, "")}
          </p>
        ) : b.kind === "ul" ? (
          <ul key={i} className="space-y-1.5">
            {b.items.map((x, j) => (
              <li key={j} className="flex gap-3">
                <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-muted" aria-hidden />
                <span>{x.replace(/\*\*/g, "")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>{b.t}</p>
        ),
      )}
    </div>
  );
}

export function AngleCard({ angle, brief, school }: { angle: string | null; brief: string; school: string }) {
  return (
    <section aria-labelledby="angle-h" className="relative overflow-hidden rounded-[26px] bg-soft p-5 md:p-6">
      <img src={bigOf("telescope")} alt="" loading="lazy" className="absolute right-4 top-4 h-[84px] w-auto md:right-6 md:h-[112px]" />
      <h2 id="angle-h" className="pr-24 text-[16px] font-semibold text-muted md:pr-36">
        How you stand out at {school}
      </h2>
      {angle && <p className="mt-1.5 max-w-[24ch] pr-20 font-serif text-[24px] leading-[1.14] md:max-w-[30ch] md:text-[28px]">{angle}</p>}
      <div className="mt-5 border-t border-soft-line pt-4">
        <Clamp lines={4} more="Read the whole plan" less="Show less">
          <Brief text={brief} />
        </Clamp>
      </div>
    </section>
  );
}
