import { createHash, randomUUID } from 'node:crypto';
import type { Email } from '@mri/shared';
import { IngestError } from './errors.ts';
import { emailFromEml, emailFromText } from './mail.ts';
import { emailFromPdf } from './pdf.ts';

export const ingestText = (text: string): Promise<Email> => emailFromText(text, 'paste');
export const ingestFile = async (filename: string, bytes: Uint8Array): Promise<Email> => {
  const ext = filename.toLowerCase().split('.').pop();
  if (!['txt', 'eml', 'pdf'].includes(ext ?? '')) throw new IngestError('UNSUPPORTED_FILE', 'Only .txt, .eml and .pdf files can be added.');
  if (!bytes.length) throw new IngestError('NO_TEXT_FOUND', `${filename} has no readable text.`);
  if (ext === 'pdf') return emailFromPdf(filename, bytes);
  if (ext === 'eml') return emailFromEml(bytes);
  const email = await emailFromText(Buffer.from(bytes).toString('utf8'), 'upload');
  if (!email.body.trim()) throw new IngestError('NO_TEXT_FOUND', `${filename} has no readable text.`);
  return email;
};
export const contentHash = (email: Email): string => createHash('sha256')
  .update([email.from ?? '', email.date ?? '', email.subject ?? '', email.body, ...email.attachments.map((a) => a.extractedText)].join('\u001f'))
  .digest('hex');
export const newEmailId = (): string => randomUUID();
