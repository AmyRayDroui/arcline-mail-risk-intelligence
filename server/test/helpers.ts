import { readFileSync } from 'node:fs';
import type { Email } from '@mri/shared';
import type { LlmClient, LlmRequest } from '../src/llm/client.ts';
import { parseSeed } from '../src/pipeline/seed.ts';

export const readJson = (path: string) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
export const readFixture = (name: string) => readFileSync(new URL(`../../fixtures/${name}`, import.meta.url), 'utf8');
export const seed = (): Email[] => parseSeed(readJson('data/mock_mailbox_data.json'), '2026-06-10T00:00:00.000Z');
export const seedEmail = (id: string): Email => seed().find((e) => e.id === id)!;

export const email = (over: Partial<Email> = {}): Email => ({
  id: 'T1', source: 'paste', from: 'a.user@arcline.com', to: ['b.user@arcline.com'], date: null,
  subject: 'Test', body: 'Hello there.', attachments: [], receivedAt: '2026-06-10T00:00:00.000Z', ...over,
});

/** A model that answers from a list. Functions may throw to simulate failures. */
export const fakeLlm = (replies: (unknown | (() => unknown))[]): LlmClient & { calls: LlmRequest[] } => {
  const calls: LlmRequest[] = [];
  return {
    provider: 'fake', model: 'fake-1', calls,
    async complete(req) {
      calls.push(req);
      const next = replies[calls.length - 1];
      if (next === undefined) throw new Error(`Unexpected call number ${calls.length}`);
      const value = typeof next === 'function' ? (next as () => unknown)() : next;
      return typeof value === 'string' ? value : JSON.stringify(value);
    },
  };
};

export const deps = { llm: null, trustedDomains: ['arcline.com'], companyName: 'Arcline', options: { sleep: async () => {} } };

export const draftA = (over = {}) => ({
  sender: null, recipients: [], date: null, subject: null, summary: 'A summary.', asks: [], facts: [], people: [],
  organizations: [], locations: [], notablePassages: [], attachmentSummaries: [], ...over,
});
export const draftB = (risk = {}, over = {}) => ({
  risk: { level: 'none', rationale: 'Nothing unusual.', tags: [], evidence: [], ...risk }, entities: [], relationships: [], ...over,
});
