export interface Segment {
  text: string;
  /** Index of the quote this text belongs to, or null for plain text. */
  quote: number | null;
}

/** The agents may change spacing, case or quote style, so match loosely. */
const toPattern = (quote: string) =>
  quote.trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/['\u2018\u2019]/g, "['\u2018\u2019]")
    .replace(/["\u201C\u201D]/g, '["\u201C\u201D]')
    .replace(/[-\u2010-\u2015]/g, '[-\u2010-\u2015]')
    .replace(/\s+/g, '\\s+');

/** Splits text into plain and quoted parts. Joining the parts gives back the text. */
export const splitByQuotes = (text: string, quotes: string[]): Segment[] => {
  const hits = quotes
    .map((q, quote) => {
      const m = q.trim() ? new RegExp(toPattern(q), 'iu').exec(text) : null;
      return m ? { start: m.index, end: m.index + m[0].length, quote } : null;
    })
    .filter((h) => h !== null)
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const out: Segment[] = [];
  let pos = 0;
  for (const h of hits) {
    const start = Math.max(h.start, pos); // an overlapping quote keeps only its new part
    if (h.end <= start) continue;
    if (start > pos) out.push({ text: text.slice(pos, start), quote: null });
    out.push({ text: text.slice(start, h.end), quote: h.quote });
    pos = h.end;
  }
  if (pos < text.length) out.push({ text: text.slice(pos), quote: null });
  return out;
};
