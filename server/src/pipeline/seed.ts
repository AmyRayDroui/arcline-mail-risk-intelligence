import { z } from 'zod';
import type { Email } from '@mri/shared';

/** The seed file uses its own field names; this is the only place that knows them. */
const SeedFile = z.object({
  emails: z.array(z.object({
    id: z.string(), from: z.string(), to: z.array(z.string()), date: z.string(),
    subject: z.string(), body: z.string(),
    attachments: z.array(z.object({ filename: z.string(), extracted_text: z.string() })),
  })),
});

export const parseSeed = (json: unknown, receivedAt = new Date().toISOString()): Email[] =>
  SeedFile.parse(json).emails.map(({ attachments, ...e }) => ({
    ...e, source: 'seed', receivedAt,
    attachments: attachments.map((a) => ({ filename: a.filename, extractedText: a.extracted_text })),
  }));
