import { describe, expect, it } from 'vitest';
import { splitByQuotes } from './quotes.ts';

const marked = (text: string, quotes: string[]) => splitByQuotes(text, quotes).filter((s) => s.quote !== null).map((s) => [s.quote, s.text]);

describe('splitByQuotes', () => {
  it('finds a quote despite spacing, case and curly quotes', () => {
    expect(marked('Well. Don’t  reply\nto this.', ["don't reply to this"])).toEqual([[0, 'Don’t  reply\nto this']]);
  });
  it('treats special characters as text', () => {
    expect(marked('Pay $47,300 (now)?', ['$47,300 (now)?'])).toEqual([[0, '$47,300 (now)?']]);
  });
  it('handles overlapping, repeated, missing and empty quotes', () => {
    const text = 'one two three four';
    expect(marked(text, ['two three', 'three four', 'two three', 'nine', ''])).toEqual([[0, 'two three'], [1, ' four']]);
  });
  it('always gives back the full text', () => {
    const text = 'שלום, קיבלתי חשבונית. Thanks!';
    expect(splitByQuotes(text, ['קיבלתי חשבונית', 'thanks']).map((s) => s.text).join('')).toBe(text);
    expect(splitByQuotes('', ['x'])).toEqual([]);
  });
});
