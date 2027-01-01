import { randomUUID } from 'node:crypto';
import { simpleParser } from 'mailparser';
import type { Email } from '@mri/shared';
import { IngestError } from './errors.ts';

const receivedAt = () => new Date().toISOString();
const parseDate = (value: string | undefined): string | null => {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};
const headerStart = /^(from|to|cc|date|sent|subject|received|return-path|delivered-to|message-id|mime-version|content-type):/i;
const hasHeaders = (text: string) => headerStart.test(text.trimStart().split(/\r?\n/, 1)[0] ?? '');

export const emailFromText = async (text: string, source: 'paste' | 'upload' = 'paste'): Promise<Email> => {
  const raw = text.trimStart();
  if (!raw.trim()) throw new IngestError('NO_TEXT_FOUND', 'There is no readable text.');
  if (!hasHeaders(raw)) return { id: randomUUID(), source, from: null, to: [], date: null, subject: null, body: raw, attachments: [], receivedAt: receivedAt() };
  const parsed = await simpleParser(raw);
  const dateLine = parsed.headerLines.find((line) => line.key === 'date' || line.key === 'sent');
  const rawDate = dateLine?.line.replace(/^[^:]+:\s*/, '').trim();
  return {
    id: randomUUID(), source,
    from: parsed.from?.value[0]?.address ?? null,
    to: [parsed.to ?? [], parsed.cc ?? []].flat().flatMap((a) => a.value).map((v) => v.address ?? '').filter(Boolean),
    date: parseDate(rawDate), subject: parsed.subject ?? null, body: parsed.text ?? '',
    attachments: parsed.attachments.map((a) => ({ filename: a.filename ?? 'attachment', extractedText: a.contentType.startsWith('text/') ? a.content.toString('utf8') : '' })),
    receivedAt: receivedAt(),
  };
};

export const emailFromEml = async (bytes: Uint8Array): Promise<Email> => emailFromText(Buffer.from(bytes).toString('utf8'), 'upload');
