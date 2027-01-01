import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { openDb } from './db/open.ts';
import { createRepo } from './db/repo.ts';
import { contentHash } from './ingest/index.ts';
import { llmFromEnv } from './llm/config.ts';
import { analyzeEmail, llmPause } from './pipeline/analyze.ts';
import { parseSeed } from './pipeline/seed.ts';
import { createQueue } from './queue.ts';

// The server runs from server/, so resolve project-root paths from this file instead of cwd.
const projectRoot = fileURLToPath(new URL('../..', import.meta.url));
const envDbPath = process.env.DB_PATH?.trim() || './data/mailbox.db';
const dbPath = envDbPath === ':memory:' ? ':memory:' : resolve(projectRoot, envDbPath);
const seedPath = resolve(projectRoot, 'data/mock_mailbox_data.json');

const port = Number(process.env.PORT) || 3001;
const companyName = process.env.COMPANY_NAME?.trim() || 'Arcline';
const trustedDomains = (process.env.TRUSTED_DOMAINS || 'arcline.com')
  .split(',')
  .map((d) => d.trim().toLowerCase())
  .filter(Boolean);

const llm = llmFromEnv(process.env);
const db = openDb(dbPath);
const repo = createRepo(db);

if (repo.progress().total === 0) {
  const rawSeed = JSON.parse(readFileSync(seedPath, 'utf8')) as unknown;
  for (const email of parseSeed(rawSeed)) {
    repo.insertEmail(email, contentHash(email));
  }
}

const requeued = repo.requeueInterrupted();
if (requeued > 0) {
  console.log(`Requeued ${requeued} interrupted email${requeued === 1 ? '' : 's'}.`);
}

const queue = createQueue({
  repo,
  gapMs: llm.gapMs,
  analyze: (email) =>
    analyzeEmail(email, {
      llm: llm.client,
      llmNote: llm.note,
      trustedDomains,
      companyName,
    }),
});

const engine = () => {
  const pause = llmPause();
  return {
    provider: llm.provider,
    model: llm.client?.model ?? null,
    available: Boolean(llm.client) && !pause,
    note: pause?.reason ?? llm.note,
  };
};

const app = createApp({ repo, queue, engine, companyName });
queue.start();

const server = app.listen(port, () => {
  const activeEngine = llm.client ? `${llm.provider} (${llm.client.model})` : `rules (${llm.provider})`;
  console.log(`API listening on http://localhost:${port} — engine: ${activeEngine}`);
  if (llm.note) console.log(llm.note);
});

let closing = false;
const shutdown = async (signal: string) => {
  if (closing) return;
  closing = true;
  console.log(`Received ${signal}, shutting down.`);
  await queue.stop();
  server.closeIdleConnections?.();
  await new Promise<void>((done) => {
    server.close(() => done());
  });
  db.close();
  process.exit(0);
};

process.once('SIGINT', () => { void shutdown('SIGINT'); });
process.once('SIGTERM', () => { void shutdown('SIGTERM'); });
