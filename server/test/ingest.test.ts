import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { emailFromEml, emailFromText } from '../src/ingest/mail.ts';
import { emailFromPdf } from '../src/ingest/pdf.ts';
import { ingestFile, contentHash } from '../src/ingest/index.ts';
import { IngestError } from '../src/ingest/errors.ts';

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../../fixtures/${name}`, import.meta.url)));
const expected = JSON.parse(readFileSync(new URL('../../fixtures/expected.json', import.meta.url), 'utf8')) as Record<string, {from?:string|null;subject?:string|null;date?:string|null;bodyContains?:string;attachments?:string[];code?:string}>;

describe('ingestion fixtures', () => {
  for (const [name, want] of Object.entries(expected)) {
    if (name.startsWith('_')) continue;
    it(name, async () => {
      if (want.code) {
        await expect(ingestFile(name, fixture(name))).rejects.toMatchObject({ code: want.code });
        return;
      }
      const email = await ingestFile(name, fixture(name));
      if (want.from !== undefined) expect(email.from).toBe(want.from);
      if (want.subject !== undefined) expect(email.subject).toBe(want.subject);
      if (want.date !== undefined) expect(email.date).toBe(want.date);
      if (want.bodyContains) expect(email.body).toContain(want.bodyContains);
      if (want.attachments) expect(email.attachments.map(a => a.filename)).toEqual(want.attachments);
    });
  }
});

it('preserves a first body line that resembles a header', async () => {
  const e = await emailFromText('Note: call me\nPlease reply.');
  expect(e.body).toBe('Note: call me\nPlease reply.');
  expect(e.subject).toBeNull();
});
it('handles leading blank lines before real headers', async () => {
  const e = await emailFromText('\n\nFrom: user@example.com\nSent: Wed, 10 Jun 2026 09:12:00 +0000\nSubject: Hello\n\nBody');
  expect(e.from).toBe('user@example.com');
  expect(e.subject).toBe('Hello');
});
it('returns null for an invalid Date header', async () => {
  const e = await emailFromText('From: user@example.com\nDate: absolutely not a date\nSubject: Hello\n\nBody');
  expect(e.date).toBeNull();
});
it('uses Sent when Date is absent', async () => {
  const e = await emailFromText('From: user@example.com\nSent: Wed, 10 Jun 2026 09:12:00 +0000\nSubject: Hello\n\nBody');
  expect(e.date).toBe('2026-06-10T09:12:00.000Z');
});
it('hashes content consistently regardless of generated id', async () => {
  const a = await emailFromText('same body');
  const b = { ...a, id: 'other' };
  expect(contentHash(a)).toBe(contentHash(b));
});
it('rejects unsupported file extensions', async () => {
  await expect(ingestFile('x.docx', new Uint8Array([1]))).rejects.toBeInstanceOf(IngestError);
});
it('parses an uploaded eml directly', async () => {
  expect((await emailFromEml(fixture('mail-in-hebrew.eml'))).subject).toBe('שאלה לגבי חשבונית');
});
it('parses bare PDFs with the file name as subject', async () => {
  const e = await emailFromPdf('letter.pdf', fixture('letter.pdf'));
  expect(e.subject).toBe('letter.pdf');
  expect(e.body).toContain('CF-2207');
});
