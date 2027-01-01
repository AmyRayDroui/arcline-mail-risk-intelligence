# How this was built

Keep this file honest. Entries are written when the work happens, including what went wrong.

## Approach

Planning and building were split between two AI agents, with a person deciding in between.

1. **Planning agent (Claude Opus 5.6).** Got the brief and the seed data. Wrote the specifications, the shared contracts, the pipeline with its tests, the design reference, and one prompt per building phase.
2. **Building agent (Amy: name the tool and model).** Gets one phase at a time. `AGENTS.md` lists the files it may not change and the proof it must give: the real output of the type check and the tests.
3. **Amy** reviews each phase, corrects it, and decides.

Why this split: the parts where a mistake is expensive, such as contracts, prompts and failure handling, were settled and tested first. The parts that are quick to redo came later.

## Log

### 0. Planning, 31 December 2026, Claude Opus 5.6

**Prompt:** "Look at the brief and the mock data prepare as many files as you deem necessary for a different agent to take from you like free gemini, grok or deepseek."

**Done without help:**

- Looked up current free model limits. Groq's free plan had dropped to 10 requests a minute and 100 a day, which decided the queue design.
- Read the seed emails for traps, listed in `docs/SEED_NOTES.md`. Found that E004's "new bank" has the same routing number as the old one in E009. Added the relationship type `held_at` so the graph shows it.
- Wrote and tested the shared contracts, LLM client, rules engine and pipeline.
- Tried the mail parser before writing about it. It silently replaces an unreadable date with the current time; this is now a documented trap.
- Installed the project from scratch as a last check. It failed: npm tried to compile `better-sqlite3` although the package ships binaries. Fixed with `.npmrc`.

**Not checked:** the prompts have not run against a real model. That is phase 5.

**Amy corrected:** <!-- Amy: what you changed or rejected after reading the plan -->

### 1. Storage and ingestion

**Date:** 1 January 2027 (retroactively recorded from commit `1165545`)

**Prompt:** Implement Phase 1 (SQLite database opening and repository, email/file ingestion, and tests).

**Done without help:**

- Implemented `server/src/db/open.ts` (`openDb`) to create the parent folder for file-backed DBs, enable `WAL` and `foreign_keys`, and run `server/src/db/schema.sql`.
- Implemented `server/src/db/repo.ts` (`createRepo`) with `insertEmail`, `listEmails`, `getEmail`, `progress`, `nextQueued` (user-added before seed, newest first), `setStatus`, `requeueInterrupted`, transactional `saveAnalysis` (`done` when all stages used `llm`, otherwise `degraded`), and `graph` from `v_graph_nodes` and `v_graph_edges`.
- Implemented `server/src/ingest/` (`errors.ts`, `index.ts`, `mail.ts`, `pdf.ts`) with `IngestError`, `ingestText`, `ingestFile` (`.txt`, `.eml`, `.pdf`), SHA-256 `contentHash` separated with `\u001f`, `newEmailId`, header-start guarding so body lines like `Note:` are preserved, `Sent:`/`Date:` raw-header parsing returning `null` for invalid dates, and `%PDF` + `unpdf` text extraction for bare PDFs.
- Added `server/test/repo.test.ts` (3 tests: insert/read/dedup, queue priority and requeue, transactional `saveAnalysis` and seed graph) and `server/test/ingest.test.ts` (20 tests covering `fixtures/expected.json` plus header/date/hash/extension edge cases).

**Known gaps from this commit (noticed during Phase 2):**

- `server/src/ingest/mail.ts` only extracts `text/*` attachments inside `.eml` files, leaving PDF attachment `extractedText` empty (e.g., `reminder_NS-4471.pdf` in `mail-with-pdf-attachment.eml`).
- `server/src/ingest/pdf.ts` throws `'The file has no readable text.'` without the filename or scan hint on corrupt/non-PDF inputs; `server/src/ingest/index.ts` lets `emailFromText` throw `'There is no readable text.'` before checking the filename for empty `.txt` uploads.
- `server/test/ingest.test.ts` checks `from`, `subject`, `date`, `bodyContains`, and attachment filenames, but does not assert `bodyOrAttachmentContains` or the exact error wording from `docs/API.md`.

**Amy corrected:** <!-- Amy: fill in -->

### 2. Queue and API

**Date:** 1 January 2027

**Prompt:** Implement Phase 2 (queue, Express API, server entrypoint, queue/API tests, and manual rules-only startup/restart check).

**Done without help:**

- Implemented `server/src/queue.ts` (`createQueue`) with single-flight processing, failure isolation (`failed` status with short message, queue continues), `gapMs` spacing only after runs with `engine === 'llm'` or `attempts > 0`, deduplicated `wake()`, and immediate sleep cancellation on `stop()`.
- Implemented `server/src/app.ts` (`createApp`) with all routes from `docs/API.md`, `multer` memory storage with a 5 MB limit, Express 5 async error handling and `/{*path}` catch-all for `client/dist`, JSON 404 for unknown `/api` paths, and a single error handler returning the `ApiError` shape. Built the `queued` response item before calling `queue.wake()` so responses never race to `processing`.
- Implemented `server/src/index.ts` resolving `DB_PATH` and `data/mock_mailbox_data.json` from `import.meta.url` relative to project root, seeding when empty, calling `requeueInterrupted()`, starting the queue, printing only the URL and active engine (never the key), and closing queue, server, and database cleanly on `SIGINT` and `SIGTERM`.
- Added `server/test/queue.test.ts` (5 fake-timer tests) and `server/test/api.test.ts` (6 supertest tests covering all routes, every error code in `docs/API.md`, all fixtures in `fixtures/expected.json`, and unknown `/api` paths).
- Verified with `npm run typecheck`, `npm test`, and a manual two-run `LLM_PROVIDER=none` startup/restart check confirming 10 emails processed to `degraded` with `pending: 0`, clean `SIGTERM` exit, and all 10 `completedAt` timestamps unchanged after restart.

**What went wrong / noticed:**

- In the sandboxed shell, tests binding loopback sockets (`llm-client.test.ts` and `api.test.ts`) failed with `EPERM` / `fetch failed`; re-running `npm test` outside the sandbox passed all 13 files (116 tests).
- The first run of `api.test.ts` failed its `companyKey` assertion because the test email used an external sender, which does not make `rulesAssess` link to `organization:arcline`; updated the test email sender to a trusted domain (`s.pillai@arcline.com`).
- Existing Phase 1 gaps noticed (left untouched to stay within Phase 2): `server/src/ingest/mail.ts` does not extract text from PDF attachments inside `.eml` files (`reminder_NS-4471.pdf` gets empty `extractedText`), and `server/src/ingest/pdf.ts` omits the filename/scan hint in its `NO_TEXT_FOUND` message (`app.ts` formats the upload error message per `docs/API.md` without modifying `pdf.ts`).

**Amy corrected:** <!-- Amy: fill in -->

### 3. Inbox and email detail

### 4. Connections graph

### 5. Live check and documentation

## Where a person stepped in

<!-- Amy: the two or three corrections that mattered most, with the prompt you used -->

## What I would do differently

<!-- Amy -->
