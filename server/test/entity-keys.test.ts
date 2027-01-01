import { describe, expect, it } from 'vitest';
import { entityFromAddress, entityKey } from '../src/pipeline/finalize.ts';

const key = (type: any, name: string, identifier: string | null = null) => entityKey({ type, name, identifier });

describe('the same thing gets the same key in every email', () => {
  it.each([
    [key('organization', 'Meridian Corp'), key('organization', 'Meridian')],
    [key('organization', 'Northgate Suppliers Inc.'), key('organization', 'northgate suppliers')],
    [key('amount', '$47,300.00'), key('amount', '$47,300')],
    [key('amount', '$300K'), key('amount', '$300,000')],
    [key('account', 'account ending 6621'), key('account', 'Northgate old account', '6621')],
    [key('account', 'routing 044000037'), key('account', 'Bank', '044000037')],
    [key('reference', 'invoice #NS-4471'), key('reference', 'NS-4471')],
    [key('person', 'S. Pillai', 'S.Pillai@arcline.com'), entityFromAddress('s.pillai@arcline.com').key],
  ])('%s', (a, b) => expect(a).toBe(b));
});

it('keeps different things apart', () => {
  expect(key('account', 'account ending 6621')).not.toBe(key('account', 'account ending 9902'));
  expect(key('person', 'Meridian')).not.toBe(key('organization', 'Meridian'));
});

it('treats shared mailboxes as organizations', () => {
  expect(entityFromAddress('all-staff@arcline.com').type).toBe('organization');
  expect(entityFromAddress('"Lena Ortiz" <l.ortiz@arcline.com>')).toMatchObject({ type: 'person', name: 'Lena Ortiz', key: 'person:l.ortiz@arcline.com' });
});
