// an essay to read, with the words a fact in their profile stands behind underlined, and the words a suggestion is about
// marked. only what's word for word in the text is marked, and two marks never overlap. pure

export type Mark = { text: string; kind: "fact" | "note"; from?: string };
export type Piece = { text: string; kind?: Mark["kind"]; from?: string };

export function pieces(text: string, marks: Mark[]): Piece[][] {
  return text
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const at = marks
        .flatMap((m) => {
          const i = m.text ? p.indexOf(m.text) : -1;
          return i < 0 ? [] : [{ ...m, i, end: i + m.text.length }];
        })
        // what to change is said before what's true, where both claim the same words
        .sort((a, b) => a.i - b.i || (a.kind === "note" ? -1 : 1));
      const out: Piece[] = [];
      let from = 0;
      for (const m of at) {
        if (m.i < from) continue;
        if (m.i > from) out.push({ text: p.slice(from, m.i) });
        out.push({ text: p.slice(m.i, m.end), kind: m.kind, ...(m.from ? { from: m.from } : {}) });
        from = m.end;
      }
      if (from < p.length) out.push({ text: p.slice(from) });
      return out;
    });
}
