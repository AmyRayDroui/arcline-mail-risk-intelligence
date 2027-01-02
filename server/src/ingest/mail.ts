import { randomUUID } from 'node:crypto';
import { simpleParser } from 'mailparser';
import type { Email } from '@mri/shared';
import { IngestError } from './errors.ts';
import { textFromPdf } from './pdf.ts';

const receivedAt = () => new Date().toISOString();
const parseDate = (value: string | undefined): string | null => {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
};
const headerStart = /^(from|to|cc|date|sent|subject|received|return-path|delivered-to|message-id|mime-version|content-type):/i;
const hasHeaders = (text: string) => headerStart.test(text.trimStart().split(/\r?\n/, 1)[0] ?? '');

/** Text files keep their bytes; PDF attachments use the same extractor as bare PDFs. */
const attachmentText = async (contentType: string, filename: string, content: Buffer): Promise<string> => {
  if (contentType.startsWith('text/')) return content.toString('utf8');
  if (contentType === 'application/pdf' || filename.toLowerCase().endsWith('.pdf')) {
    try {
      return await textFromPdf(content);
    } catch (error) {
      if (error instanceof IngestError) return '';
      throw error;
    }
  }
  return '';
};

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
    attachments: await Promise.all(parsed.attachments.map(async (a) => {
      const filename = a.filename ?? 'attachment';
      const contentType = a.contentType.toLowerCase();
      return { filename, extractedText: await attachmentText(contentType, filename, a.content) };
    })),
    receivedAt: receivedAt(),
  };
};

export const emailFromEml = async (bytes: Uint8Array): Promise<Email> => emailFromText(Buffer.from(bytes).toString('utf8'), 'upload');
