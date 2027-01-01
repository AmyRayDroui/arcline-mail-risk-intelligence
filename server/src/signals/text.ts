/** Text helpers shared by grounding, signals and the rules engine. */

export const squash = (s: string): string =>
  s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2010-\u2015]/g, '-').replace(/\s+/g, ' ').trim();

/** True when `quote` appears in `source`, ignoring case, spacing and quote style. */
export const contains = (source: string, quote: string): boolean => {
  const q = squash(quote).toLowerCase();
  return q.length > 0 && squash(source).toLowerCase().includes(q);
};

export const sentences = (text: string): string[] =>
  squash(text).split(/(?<=[.!?])\s+(?=[\p{Lu}"'\d])/u).map((s) => s.trim()).filter(Boolean);

/** "Name <a@b.com>" → "a@b.com"; plain addresses pass through, lowercased. */
export const addressOf = (raw: string): string =>
  (raw.match(/[^\s<>"',;]+@[^\s<>"',;]+/)?.[0] ?? raw).toLowerCase();

export const domainOf = (raw: string): string | null => {
  const at = addressOf(raw).split('@');
  return at.length === 2 && at[1] ? at[1] : null;
};

/** Amounts to a number: "$47,300.00" → 47300, "$1.2M" → 1200000. */
export const parseAmount = (raw: string): { currency: string; value: number } | null => {
  const m = raw.match(/(US\$|USD|\$|€|EUR|£|GBP|₪|ILS|NIS)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|m|bn?|thousand|million|billion)?\b/i);
  if (!m?.[2]) return null;
  const unit = (m[3] ?? '').toLowerCase()[0];
  const scale = unit === 'k' || unit === 't' ? 1e3 : unit === 'm' ? 1e6 : unit === 'b' ? 1e9 : 1;
  const value = Math.round(Number(m[2].replace(/,/g, '')) * scale * 100) / 100;
  if (!Number.isFinite(value)) return null;
  const c = `${m[1] ?? ''} ${raw.slice((m.index ?? 0) + m[0].length)}`.toUpperCase();
  const currency = /€|EUR/.test(c) ? 'EUR' : /£|GBP/.test(c) ? 'GBP' : /₪|ILS|NIS/.test(c) ? 'ILS' : 'USD';
  return { currency, value };
};

export const AMOUNT_RE = /(?:US\$|\$|€|£|₪)\s?\d[\d,]*(?:\.\d+)?\s?(?:k|m|bn?|thousand|million|billion)?\b/gi;
