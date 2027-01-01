import { describe, expect, it } from 'vitest';
import { computeSignals, linkHosts, lookalikeOf } from '../src/signals/signals.ts';
import { contains, parseAmount } from '../src/signals/text.ts';
import { email, seedEmail } from './helpers.ts';

const trusted = ['arcline.com'];

describe('lookalikeOf', () => {
  it.each(['arclne-corp.com', 'arclline-portal.com', 'arcIine.com', 'arc1ine.com', 'arcline-support.com', 'arcline.co', 'login.arcline-hr.net'])('flags %s', (d) => {
    expect(lookalikeOf(d, trusted)).toBe('arcline.com');
  });
  it.each(['arcline.com', 'mail.arcline.com', 'airline.com', 'northgate-suppliers.com', 'partnerlogistics.com', 'gmail.com'])('accepts %s', (d) => {
    expect(lookalikeOf(d, trusted)).toBeNull();
  });
});

it('reads defanged links', () => {
  expect(linkHosts('see hxxp://bad-site.com/reset?id=1 or https://ok[.]example/x')).toEqual(['bad-site.com', 'ok.example']);
});

it('reports the direction of outside mail', () => {
  const codes = (id: string) => computeSignals(seedEmail(id), trusted).map((s) => s.code);
  expect(codes('E003')).toEqual(['personal_mailbox_recipient']);
  expect(codes('E008')).toEqual(['lookalike_sender_domain', 'lookalike_link_domain']);
  expect(codes('E002')).toEqual([]);
  expect(computeSignals(email({ from: null, to: [] }), trusted)).toEqual([]);
});

it.each([['$47,300.00', 47300, 'USD'], ['$1.2M', 1200000, 'USD'], ['$300K', 300000, 'USD'], ['€900', 900, 'EUR'], ['₪12,500', 12500, 'ILS'], ['1200 EUR', 1200, 'EUR']])('parses %s', (raw, value, currency) => {
  expect(parseAmount(raw)).toEqual({ value, currency });
});

it('matches quotes despite spacing and curly quotes', () => {
  expect(contains('Don’t  reply\nto this', "don't reply to this")).toBe(true);
  expect(contains('Hello', '')).toBe(false);
});
