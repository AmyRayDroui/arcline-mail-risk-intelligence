import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EmailDetail, EmailListItem, EmailListResponse, GraphResponse } from '@mri/shared';
import { createApp } from '../src/app.ts';
import { openDb } from '../src/db/open.ts';
import { createRepo } from '../src/db/repo.ts';
import { contentHash } from '../src/ingest/index.ts';
import { analyzeEmail } from '../src/pipeline/analyze.ts';
import { createQueue } from '../src/queue.ts';
import { deps, email } from './helpers.ts';

const fixture = (name: string) => readFileSync(new URL(`../../fixtures/${name}`, import.meta.url));
const expectedFixtures = JSON.parse(
  readFileSync(new URL('../../fixtures/expected.json', import.meta.url), 'utf8'),
) as Record<string, { http: number; code?: string; from?: string | null; subject?: string | null; date?: string | null }>;

const createTestContext = (opts?: { companyName?: string; withRealQueue?: boolean }) => {
  const db = openDb(':memory:');
  const repo = createRepo(db);
  let wakeCalls = 0;
  const realQueue = opts?.withRealQueue
    ? createQueue({ repo, gapMs: 0, analyze: (e) => analyzeEmail(e, deps) })
    : null;
  const queue = {
    wake() {
      wakeCalls += 1;
      realQueue?.wake();
    },
  };
  const app = createApp({
    repo,
    queue,
    companyName: opts?.companyName ?? 'Arcline',
    engine: () => ({
      provider: 'none',
      model: null,
      available: false,
      note: 'AI is turned off. Results come from the built-in rules.',
    }),
  });
  return { db, repo, app, getWakeCalls: () => wakeCalls, stop: () => realQueue?.stop() };
};

describe('API routes', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('serves health, list, detail, reanalyze, and graph routes', async () => {
    const ctx = createTestContext();
    try {
      const health = await request(ctx.app).get('/api/health');
      expect(health.status).toBe(200);
      expect(health.body).toEqual({ ok: true });

      const emptyList = await request(ctx.app).get('/api/emails');
      expect(emptyList.status).toBe(200);
      const listBody = emptyList.body as EmailListResponse;
      expect(listBody.emails).toEqual([]);
      expect(listBody.progress).toEqual({ total: 0, pending: 0 });
      expect(listBody.engine.available).toBe(false);

      const pasted = await request(ctx.app)
        .post('/api/emails')
        .send({ text: 'From: s.pillai@arcline.com\nTo: finance@arcline.com\nSubject: Invoice update\n\nPlease review the quarterly report.' });
      expect(pasted.status).toBe(201);
      const created = pasted.body as EmailListItem;
      expect(created.status).toBe('queued');
      expect(pasted.headers.location).toBe(`/api/emails/${created.id}`);
      expect(ctx.getWakeCalls()).toBe(1);

      const detailRes = await request(ctx.app).get(`/api/emails/${created.id}`);
      expect(detailRes.status).toBe(200);
      const detail = detailRes.body as EmailDetail;
      expect(detail.email.id).toBe(created.id);
      expect(detail.status).toBe('queued');
      expect(detail.analysis).toBeNull();

      // Analyze and confirm graph includes companyKey when present.
      const analysis = await analyzeEmail(detail.email, deps);
      ctx.repo.saveAnalysis(analysis);

      const graphRes = await request(ctx.app).get('/api/graph');
      expect(graphRes.status).toBe(200);
      const graph = graphRes.body as GraphResponse;
      expect(graph.nodes.length).toBeGreaterThan(0);
      expect(graph.companyKey).toBe('organization:arcline');

      const reanalyze = await request(ctx.app).post(`/api/emails/${created.id}/reanalyze`);
      expect(reanalyze.status).toBe(202);
      expect((reanalyze.body as EmailListItem).status).toBe('queued');
      expect(ctx.getWakeCalls()).toBe(2);
    } finally {
      ctx.db.close();
    }
  });

  it('returns companyKey as null when the company node is absent', async () => {
    const ctx = createTestContext({ companyName: 'NonexistentCorp' });
    try {
      const res = await request(ctx.app).get('/api/graph');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ companyKey: null, nodes: [], edges: [] });
    } finally {
      ctx.db.close();
    }
  });

  it('returns status queued immediately even when queue.wake starts processing synchronously', async () => {
    const ctx = createTestContext({ withRealQueue: true });
    try {
      const res = await request(ctx.app).post('/api/emails').send({ text: 'Hello from a user.' });
      expect(res.status).toBe(201);
      expect((res.body as EmailListItem).status).toBe('queued');
      await ctx.stop();
    } finally {
      ctx.db.close();
    }
  });

  it('returns every documented error code with the ApiError shape', async () => {
    const ctx = createTestContext();
    try {
      // VALIDATION: empty paste & missing file & oversized paste
      const emptyPaste = await request(ctx.app).post('/api/emails').send({ text: '   ' });
      expect(emptyPaste.status).toBe(400);
      expect(emptyPaste.body).toEqual({
        error: { code: 'VALIDATION', message: 'Paste the text of an email first.' },
      });

      const tooLongPaste = await request(ctx.app).post('/api/emails').send({ text: 'a'.repeat(200_001) });
      expect(tooLongPaste.status).toBe(400);
      expect(tooLongPaste.body.error.code).toBe('VALIDATION');

      const missingFile = await request(ctx.app).post('/api/emails/upload');
      expect(missingFile.status).toBe(400);
      expect(missingFile.body).toEqual({
        error: { code: 'VALIDATION', message: 'Choose a file first.' },
      });

      // NO_TEXT_FOUND: header-only empty paste
      const emptyHeaders = await request(ctx.app).post('/api/emails').send({ text: 'From: a@b.com\n\n   ' });
      expect(emptyHeaders.status).toBe(422);
      expect(emptyHeaders.body).toEqual({
        error: { code: 'NO_TEXT_FOUND', message: 'There is no readable text.' },
      });

      // NOT_FOUND: get and reanalyze
      const notFoundGet = await request(ctx.app).get('/api/emails/missing');
      expect(notFoundGet.status).toBe(404);
      expect(notFoundGet.body).toEqual({
        error: { code: 'NOT_FOUND', message: 'This email is not in the mailbox.' },
      });

      const notFoundReanalyze = await request(ctx.app).post('/api/emails/missing/reanalyze');
      expect(notFoundReanalyze.status).toBe(404);
      expect(notFoundReanalyze.body).toEqual({
        error: { code: 'NOT_FOUND', message: 'This email is not in the mailbox.' },
      });

      // DUPLICATE: paste same email twice
      const first = await request(ctx.app).post('/api/emails').send({ text: 'Unique email body.' });
      expect(first.status).toBe(201);
      const duplicate = await request(ctx.app).post('/api/emails').send({ text: 'Unique email body.' });
      expect(duplicate.status).toBe(409);
      expect(duplicate.body).toEqual({
        error: {
          code: 'DUPLICATE',
          message: 'This email is already in the mailbox.',
          details: { id: (first.body as EmailListItem).id },
        },
      });

      // UNSUPPORTED_FILE
      const unsupported = await request(ctx.app)
        .post('/api/emails/upload')
        .attach('file', fixture('unsupported.docx'), 'unsupported.docx');
      expect(unsupported.status).toBe(415);
      expect(unsupported.body).toEqual({
        error: { code: 'UNSUPPORTED_FILE', message: 'Only .txt, .eml and .pdf files can be added.' },
      });

      // FILE_TOO_LARGE
      const big = Buffer.alloc(5 * 1024 * 1024 + 1, 'a');
      const tooLarge = await request(ctx.app)
        .post('/api/emails/upload')
        .attach('file', big, 'huge.txt');
      expect(tooLarge.status).toBe(413);
      expect(tooLarge.body).toEqual({
        error: { code: 'FILE_TOO_LARGE', message: 'The file is larger than 5 MB.' },
      });

      // INTERNAL
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(ctx.repo, 'listEmails').mockImplementationOnce(() => {
        throw new Error('database exploded secret');
      });
      const internal = await request(ctx.app).get('/api/emails');
      expect(internal.status).toBe(500);
      expect(internal.body).toEqual({
        error: { code: 'INTERNAL', message: 'Something went wrong on the server. Try again.' },
      });
    } finally {
      ctx.db.close();
    }
  });

  it('handles every file in fixtures/ according to fixtures/expected.json', async () => {
    const ctx = createTestContext();
    try {
      for (const [name, want] of Object.entries(expectedFixtures)) {
        if (name.startsWith('_')) continue;
        const res = await request(ctx.app)
          .post('/api/emails/upload')
          .attach('file', fixture(name), name);
        expect(res.status, name).toBe(want.http);

        if (want.code) {
          expect(res.body.error.code, name).toBe(want.code);
          if (want.code === 'NO_TEXT_FOUND' && name.endsWith('.pdf')) {
            expect(res.body.error.message, name).toBe(`${name} has no readable text. It may be a scan. Paste the text instead.`);
          }
          if (want.code === 'NO_TEXT_FOUND' && !name.endsWith('.pdf')) {
            expect(res.body.error.message, name).toBe(`${name} has no readable text.`);
          }
          continue;
        }

        const item = res.body as EmailListItem;
        expect(res.headers.location, name).toBe(`/api/emails/${item.id}`);
        expect(item.status, name).toBe('queued');
        if (want.from !== undefined) expect(item.from, name).toBe(want.from);
        if (want.subject !== undefined) expect(item.subject, name).toBe(want.subject);
        if (want.date !== undefined) expect(item.date, name).toBe(want.date);
      }
    } finally {
      ctx.db.close();
    }
  });

  it('returns JSON 404 for unknown /api paths', async () => {
    const ctx = createTestContext();
    try {
      ctx.repo.insertEmail(email({ id: 'seed-1' }), contentHash(email({ id: 'seed-1' })));
      const res = await request(ctx.app).get('/api/does-not-exist');
      expect(res.status).toBe(404);
      expect(res.headers['content-type']).toContain('application/json');
      expect(res.body).toEqual({
        error: { code: 'NOT_FOUND', message: 'This endpoint does not exist.' },
      });
    } finally {
      ctx.db.close();
    }
  });
});
