import express, { type ErrorRequestHandler, type Response } from 'express';
import multer from 'multer';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ApiError, ApiErrorCode, EmailListItem, EmailListResponse } from '@mri/shared';
import type { createRepo } from './db/repo.ts';
import { IngestError } from './ingest/errors.ts';
import { contentHash, ingestFile, ingestText } from './ingest/index.ts';
import { entityKey } from './pipeline/finalize.ts';
import type { Queue } from './queue.ts';

const MAX_PASTE_CHARS = 200_000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const CLIENT_DIST = fileURLToPath(new URL('../../client/dist', import.meta.url));

export interface AppDeps {
  repo: ReturnType<typeof createRepo>;
  queue: Pick<Queue, 'wake'>;
  engine: () => EmailListResponse['engine'];
  companyName: string;
}

class ApiHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiHttpError';
  }
}

const sendError = (
  res: Response,
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: unknown,
) => {
  const body: ApiError = {
    error: details !== undefined ? { code, message, details } : { code, message },
  };
  res.status(status).json(body);
};

const findListItem = (repo: ReturnType<typeof createRepo>, id: string): EmailListItem => {
  const item = repo.listEmails().find((e) => e.id === id);
  if (!item) throw new ApiHttpError(500, 'INTERNAL', 'Something went wrong on the server. Try again.');
  return item;
};

const statusForIngest = (code: ApiErrorCode): number => {
  switch (code) {
    case 'UNSUPPORTED_FILE': return 415;
    case 'FILE_TOO_LARGE': return 413;
    case 'NO_TEXT_FOUND': return 422;
    case 'DUPLICATE': return 409;
    case 'NOT_FOUND': return 404;
    case 'INTERNAL': return 500;
    default: return 400;
  }
};

export const createApp = ({ repo, queue, engine, companyName }: AppDeps) => {
  const app = express();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_BYTES },
  });

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/emails', (_req, res) => {
    const body: EmailListResponse = {
      emails: repo.listEmails(),
      progress: repo.progress(),
      engine: engine(),
    };
    res.json(body);
  });

  app.get('/api/emails/:id', (req, res) => {
    const detail = repo.getEmail(req.params.id);
    if (!detail) throw new ApiHttpError(404, 'NOT_FOUND', 'This email is not in the mailbox.');
    res.json(detail);
  });

  app.post('/api/emails', async (req, res) => {
    const text: unknown = req.body?.text;
    if (typeof text !== 'string' || !text.trim()) {
      throw new ApiHttpError(400, 'VALIDATION', 'Paste the text of an email first.');
    }
    if (text.length > MAX_PASTE_CHARS) {
      throw new ApiHttpError(400, 'VALIDATION', 'The pasted text is longer than 200,000 characters.');
    }

    const email = await ingestText(text);
    if (!email.body.trim() && !email.subject?.trim() && email.attachments.every((a) => !a.extractedText.trim())) {
      throw new ApiHttpError(422, 'NO_TEXT_FOUND', 'There is no readable text.');
    }

    const result = repo.insertEmail(email, contentHash(email));
    if (!result.inserted) {
      throw new ApiHttpError(409, 'DUPLICATE', 'This email is already in the mailbox.', { id: result.id });
    }

    // Build the response before waking the queue so status is guaranteed to be 'queued'.
    const item = findListItem(repo, result.id);
    queue.wake();
    res.status(201).location(`/api/emails/${result.id}`).json(item);
  });

  app.post('/api/emails/upload', upload.single('file'), async (req, res) => {
    if (!req.file) {
      throw new ApiHttpError(400, 'VALIDATION', 'Choose a file first.');
    }

    const filename = req.file.originalname;
    const isPdf = filename.toLowerCase().endsWith('.pdf');
    let email;
    try {
      email = await ingestFile(filename, req.file.buffer);
    } catch (err) {
      if (err instanceof IngestError && err.code === 'NO_TEXT_FOUND') {
        const message = isPdf
          ? `${filename} has no readable text. It may be a scan. Paste the text instead.`
          : `${filename} has no readable text.`;
        throw new ApiHttpError(422, 'NO_TEXT_FOUND', message);
      }
      throw err;
    }

    const result = repo.insertEmail(email, contentHash(email));
    if (!result.inserted) {
      throw new ApiHttpError(409, 'DUPLICATE', 'This email is already in the mailbox.', { id: result.id });
    }

    const item = findListItem(repo, result.id);
    queue.wake();
    res.status(201).location(`/api/emails/${result.id}`).json(item);
  });

  app.post('/api/emails/:id/reanalyze', (req, res) => {
    const existing = repo.getEmail(req.params.id);
    if (!existing) throw new ApiHttpError(404, 'NOT_FOUND', 'This email is not in the mailbox.');

    repo.setStatus(req.params.id, 'queued', null);
    const item = findListItem(repo, req.params.id);
    queue.wake();
    res.status(202).json(item);
  });

  app.get('/api/graph', (_req, res) => {
    const { nodes, edges } = repo.graph();
    const target = entityKey({ type: 'organization', name: companyName, identifier: null });
    const companyKey = nodes.some((n) => n.key === target) ? target : null;
    res.json({ companyKey, nodes, edges });
  });

  app.use('/api', (_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'This endpoint does not exist.');
  });

  if (existsSync(join(CLIENT_DIST, 'index.html'))) {
    app.use(express.static(CLIENT_DIST));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(join(CLIENT_DIST, 'index.html'));
    });
  }

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof ApiHttpError) {
      sendError(res, err.status, err.code, err.message, err.details);
      return;
    }
    if (err instanceof IngestError) {
      sendError(res, statusForIngest(err.code), err.code, err.message);
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        sendError(res, 413, 'FILE_TOO_LARGE', 'The file is larger than 5 MB.');
        return;
      }
      sendError(res, 400, 'VALIDATION', 'Choose a file first.');
      return;
    }
    if (typeof err === 'object' && err !== null && 'type' in err) {
      const type = (err as { type?: unknown }).type;
      if (type === 'entity.parse.failed') {
        sendError(res, 400, 'VALIDATION', 'The request body is not valid JSON.');
        return;
      }
      if (type === 'entity.too.large') {
        sendError(res, 400, 'VALIDATION', 'The pasted text is longer than 200,000 characters.');
        return;
      }
    }
    console.error('Unhandled server error:', err);
    sendError(res, 500, 'INTERNAL', 'Something went wrong on the server. Try again.');
  };

  app.use(errorHandler);
  return app;
};
