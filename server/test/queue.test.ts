import type { Analysis, Email } from '@mri/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueue, type QueueRepo } from '../src/queue.ts';
import { email } from './helpers.ts';

const makeAnalysis = (
  id: string,
  stage: { engine: 'llm' | 'rules'; attempts: number },
): Analysis => ({
  emailId: id,
  extraction: {
    emailId: id,
    sender: null,
    recipients: [],
    date: null,
    subject: null,
    summary: 'Summary.',
    asks: [],
    facts: [],
    people: [],
    organizations: [],
    locations: [],
    notablePassages: [],
    attachmentSummaries: [],
    signals: [],
  },
  assessment: {
    level: 'none',
    rationale: 'No risk found.',
    tags: [],
    evidence: [],
    raisedFrom: null,
    entities: [],
    relationships: [],
  },
  stages: [
    {
      stage: 'extraction',
      engine: stage.engine,
      model: stage.engine === 'llm' ? 'fake-1' : null,
      attempts: stage.attempts,
      durationMs: 0,
      fallbackReason: stage.engine === 'rules' ? 'AI is turned off' : null,
      warnings: [],
    },
    {
      stage: 'risk',
      engine: stage.engine,
      model: stage.engine === 'llm' ? 'fake-1' : null,
      attempts: stage.attempts,
      durationMs: 0,
      fallbackReason: stage.engine === 'rules' ? 'AI is turned off' : null,
      warnings: [],
    },
  ],
  completedAt: '2026-06-10T00:00:00.000Z',
});

const makeFakeRepo = (initial: Email[]) => {
  const items = new Map(initial.map((e) => [e.id, e]));
  const status = new Map(initial.map((e) => [e.id, 'queued' as string]));
  const errors = new Map<string, string | null>();
  const saved: Analysis[] = [];
  const order: string[] = [];

  const repo: QueueRepo = {
    nextQueued() {
      for (const [id, e] of items) {
        if (status.get(id) === 'queued') return e;
      }
      return null;
    },
    setStatus(id, next, err = null) {
      status.set(id, next);
      errors.set(id, err);
      if (next === 'processing') order.push(id);
    },
    saveAnalysis(analysis) {
      saved.push(analysis);
      status.set(analysis.emailId, analysis.stages.every((s) => s.engine === 'llm') ? 'done' : 'degraded');
    },
  };

  return { repo, status, errors, saved, order };
};

const flushMicrotasks = async (turns = 10) => {
  for (let i = 0; i < turns; i += 1) await Promise.resolve();
};

describe('createQueue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-10T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('processes queued emails strictly in order, one at a time', async () => {
    const { repo, status, order, saved } = makeFakeRepo([
      email({ id: 'first' }),
      email({ id: 'second' }),
      email({ id: 'third' }),
    ]);

    let active = 0;
    let maxActive = 0;
    const queue = createQueue({
      repo,
      gapMs: 0,
      analyze: async (e) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await Promise.resolve();
        active -= 1;
        return makeAnalysis(e.id, { engine: 'rules', attempts: 0 });
      },
    });

    queue.start();
    await flushMicrotasks(20);
    await queue.stop();

    expect(order).toEqual(['first', 'second', 'third']);
    expect(maxActive).toBe(1);
    expect(saved.map((a) => a.emailId)).toEqual(['first', 'second', 'third']);
    expect(status.get('first')).toBe('degraded');
    expect(status.get('second')).toBe('degraded');
    expect(status.get('third')).toBe('degraded');
  });

  it('marks a throwing analysis as failed and continues with the next email', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { repo, status, errors, order } = makeFakeRepo([
      email({ id: 'boom' }),
      email({ id: 'ok' }),
    ]);

    const queue = createQueue({
      repo,
      gapMs: 10_000,
      analyze: async (e) => {
        if (e.id === 'boom') throw new Error('Pipeline crashed badly');
        return makeAnalysis(e.id, { engine: 'llm', attempts: 1 });
      },
    });

    queue.start();
    await flushMicrotasks(20);
    await queue.stop();

    expect(order).toEqual(['boom', 'ok']);
    expect(status.get('boom')).toBe('failed');
    expect(errors.get('boom')).toBe('Pipeline crashed badly');
    expect(status.get('ok')).toBe('done');
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });

  it('waits gapMs from previous start after a model run or failed attempts, but not after rules only', async () => {
    const { repo, order } = makeFakeRepo([
      email({ id: 'llm-1' }),
      email({ id: 'fallback-after-attempt' }),
      email({ id: 'rules-1' }),
      email({ id: 'rules-2' }),
    ]);

    const starts = new Map<string, number>();
    const queue = createQueue({
      repo,
      gapMs: 10_000,
      analyze: async (e) => {
        starts.set(e.id, Date.now());
        if (e.id === 'llm-1') return makeAnalysis(e.id, { engine: 'llm', attempts: 1 });
        if (e.id === 'fallback-after-attempt') return makeAnalysis(e.id, { engine: 'rules', attempts: 2 });
        return makeAnalysis(e.id, { engine: 'rules', attempts: 0 });
      },
    });

    const t0 = Date.now();
    queue.start();
    await flushMicrotasks();
    expect(order).toEqual(['llm-1']);

    await vi.advanceTimersByTimeAsync(9_999);
    await flushMicrotasks();
    expect(order).toEqual(['llm-1']);

    await vi.advanceTimersByTimeAsync(1);
    await flushMicrotasks();
    expect(order).toEqual(['llm-1', 'fallback-after-attempt']);
    expect(starts.get('fallback-after-attempt')! - t0).toBe(10_000);

    // fallback-after-attempt had attempts > 0, so gapMs still applies before rules-1.
    await vi.advanceTimersByTimeAsync(9_999);
    await flushMicrotasks();
    expect(order).toEqual(['llm-1', 'fallback-after-attempt']);

    await vi.advanceTimersByTimeAsync(1);
    await flushMicrotasks();
    // rules-1 ran with rules and attempts === 0, so rules-2 runs immediately with no wait.
    expect(order).toEqual(['llm-1', 'fallback-after-attempt', 'rules-1', 'rules-2']);
    expect(starts.get('rules-1')! - t0).toBe(20_000);
    expect(starts.get('rules-2')! - starts.get('rules-1')!).toBe(0);

    await queue.stop();
  });

  it('never starts two loops on double wake()', async () => {
    const { repo, order } = makeFakeRepo([
      email({ id: 'e1' }),
      email({ id: 'e2' }),
    ]);

    let resolveFirst!: (value: Analysis) => void;
    let calls = 0;
    const queue = createQueue({
      repo,
      gapMs: 0,
      analyze: (e) => {
        calls += 1;
        if (calls === 1) {
          return new Promise<Analysis>((resolve) => { resolveFirst = resolve; });
        }
        return Promise.resolve(makeAnalysis(e.id, { engine: 'rules', attempts: 0 }));
      },
    });

    queue.wake();
    queue.wake();
    queue.wake();
    await flushMicrotasks();

    expect(calls).toBe(1);
    expect(order).toEqual(['e1']);

    resolveFirst(makeAnalysis('e1', { engine: 'rules', attempts: 0 }));
    await flushMicrotasks(20);
    await queue.stop();

    expect(calls).toBe(2);
    expect(order).toEqual(['e1', 'e2']);
  });

  it('ends an active wait immediately when stop() is called', async () => {
    const { repo, status, order } = makeFakeRepo([
      email({ id: 'e1' }),
      email({ id: 'e2' }),
    ]);

    const queue = createQueue({
      repo,
      gapMs: 30_000,
      analyze: async (e) => makeAnalysis(e.id, { engine: 'llm', attempts: 1 }),
    });

    queue.start();
    await flushMicrotasks();
    expect(order).toEqual(['e1']);
    expect(status.get('e2')).toBe('queued');

    const stopPromise = queue.stop();
    await stopPromise;

    expect(status.get('e2')).toBe('queued');
    expect(order).toEqual(['e1']);
  });
});
