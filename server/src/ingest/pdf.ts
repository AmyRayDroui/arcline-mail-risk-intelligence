import { randomUUID } from 'node:crypto';
import { extractText, getDocumentProxy } from 'unpdf';
import type { Email } from '@mri/shared';
import { IngestError } from './errors.ts';

export const textFromPdf = async (bytes: Uint8Array): Promise<string> => {
  if (Buffer.from(bytes).subarray(0, 4).toString() !== '%PDF') throw new IngestError('NO_TEXT_FOUND', 'The file has no readable text.');
  try {
    const pdf = await getDocumentProxy(bytes);
    const result = await extractText(pdf, { mergePages: true });
    return result.text.trim();
  } catch { throw new IngestError('NO_TEXT_FOUND', 'The file has no readable text.'); }
};
export const emailFromPdf = async (filename: string, bytes: Uint8Array): Promise<Email> => {
  const body = await textFromPdf(bytes);
  if (!body) throw new IngestError('NO_TEXT_FOUND', `${filename} has no readable text. It may be a scan. Paste the text instead.`);
  return { id: randomUUID(), source: 'upload', from: null, to: [], date: null, subject: filename, body, attachments: [], receivedAt: new Date().toISOString() };
};
