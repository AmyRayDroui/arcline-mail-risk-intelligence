import type { Analysis, Email } from '@mri/shared';
import type { createRepo } from './db/repo.ts';

export type QueueRepo = Pick<ReturnType<typeof createRepo>, 'nextQueued' | 'setStatus' | 'saveAnalysis'>;

export interface QueueDeps {
  repo: QueueRepo;
  analyze: (email: Email) => Promise<Analysis>;
  gapMs: number;
}

export interface Queue {
  start(): void;
  wake(): void;
  stop(): Promise<void>;
}

const shortError = (err: unknown): string => {
  const message = err instanceof Error ? err.message.trim() : '';
  return message ? message.slice(0, 200) : 'Analysis failed.';
};

export const createQueue = ({ repo, analyze, gapMs }: QueueDeps): Queue => {
  let running = false;
  let stopped = false;
  let wakePending = false;
  let lastModelStart: number | null = null;
  let sleepTimer: ReturnType<typeof setTimeout> | null = null;
  let sleepResolve: (() => void) | null = null;
  let loopPromise: Promise<void> | null = null;

  const endSleep = () => {
    if (sleepTimer !== null) {
      clearTimeout(sleepTimer);
      sleepTimer = null;
    }
    const resolve = sleepResolve;
    sleepResolve = null;
    resolve?.();
  };

  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      sleepResolve = resolve;
      sleepTimer = setTimeout(() => {
        sleepTimer = null;
        sleepResolve = null;
        resolve();
      }, ms);
    });

  const runLoop = async (): Promise<void> => {
    running = true;
    try {
      while (!stopped) {
        wakePending = false;
        const email = repo.nextQueued();
        if (!email) {
          if (wakePending) continue;
          break;
        }

        // Wait only after a run that actually called the model, to stay within provider rate limits.
        if (lastModelStart !== null && gapMs > 0) {
          const remaining = lastModelStart + gapMs - Date.now();
          if (remaining > 0) {
            await sleep(remaining);
            if (stopped) break;
          }
        }

        const startedAt = Date.now();
        repo.setStatus(email.id, 'processing');
        try {
          const analysis = await analyze(email);
          repo.saveAnalysis(analysis);
          const calledModel = analysis.stages.some((s) => s.engine === 'llm' || s.attempts > 0);
          lastModelStart = calledModel ? startedAt : null;
        } catch (err) {
          console.error(`Failed to analyze email ${email.id}:`, err);
          repo.setStatus(email.id, 'failed', shortError(err));
          lastModelStart = null;
        }
      }
    } finally {
      running = false;
      loopPromise = null;
      if (wakePending && !stopped) {
        wakePending = false;
        loopPromise = runLoop();
      }
    }
  };

  const wake = () => {
    if (stopped) return;
    if (running) {
      wakePending = true;
      return;
    }
    loopPromise = runLoop();
  };

  const start = () => {
    stopped = false;
    wake();
  };

  const stop = (): Promise<void> => {
    stopped = true;
    wakePending = false;
    endSleep();
    return loopPromise ?? Promise.resolve();
  };

  return { start, wake, stop };
};
