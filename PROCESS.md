# How this was built

Keep this file honest. Entries are written when the work happens, including what went wrong.

## Approach

Planning and building were split between two AI agents, with a person deciding in between.

1. **Planning agent (Claude Opus 5.6).** Got the brief and the seed data. Wrote the specifications, the shared contracts, the pipeline with its tests, the design reference, and one prompt per building phase.
2. **Building agent (Freebuff coding agent).** Gets one phase at a time. `AGENTS.md` lists the files it may not change and the proof it must give: the real output of the type check and the tests.
3. **Amy** set the direction, reviewed each phase, and decided what changed. The log records no code corrections from her in phases 1–5; her recorded interventions were the live-check key, documentation and diagram changes, the time estimate, and the review fixes in phase 6.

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

### 3. Inbox and email detail

**Date:** 1 January 2027

**Prompt:** Implement Phase 3 (API client, React Query hooks, app shell, inbox, email detail, add-email dialog, placeholder `/connections` page, visual checks at 1440px and 390px after each stage, and Testing Library tests with mocked `fetch`).

**Done without help:**

- Built `client/src/api/client.ts` (`ApiRequestError` with typed codes including `NETWORK` when `fetch` rejects) and `client/src/api/queries.ts` (`useEmailList` polling every 2 seconds only while `progress.pending > 0`, `useEmailDetail` invalidating when the email's status changes in the list, plus add-text, add-file, and reanalyze mutations).
- Built shared helpers and components: `client/src/lib/format.ts`, `client/src/components/AppShell.tsx`, `RiskBadge.tsx`, `StateMessage.tsx`, and CSS Modules using only `client/src/styles/tokens.css`.
- Built `client/src/features/inbox/` (`InboxFilters.tsx` with URL-backed `?q=&level=`, `InboxList.tsx` with skeleton loading state, `InboxPage.tsx`), `client/src/features/detail/` (`Verdict.tsx`, `AnnotatedText.tsx` using `splitByQuotes` with plain-text rendering only, `MarginNotes.tsx` with grouped note numbers and hover/focus/click linking, `FactList.tsx`, `ConnectionList.tsx`, `EngineNote.tsx`, `EmailDetailView.tsx`), `client/src/features/add-email/AddEmailDialog.tsx` (native `<dialog>`, paste, file picker, drag-and-drop, keeps input on error, handles `DUPLICATE` with "Open it"), and placeholder `client/src/features/connections/ConnectionsPage.tsx`.
- Visually checked each stage at 1440px and 390px against `docs/design/screens/` using Orca's browser with the server running `LLM_PROVIDER=none`.
- Added 6 Testing Library tests in `client/src/App.test.tsx` (filter and search, pending "Analyzing", degraded fallback reason, hostile email text with no HTML injected, dialog keeps input on error, server-down "Try again").
- Verified `npm run typecheck`, `npm test` (13 files, 121 tests), and `npm run build` all pass.

**What went wrong / noticed:**

- In `EmailDetailView.tsx`, quote 1 on `E004` was the subject line rather than body/attachment text, so `MarginNotes` initially labeled it "Quote not matched verbatim". Added `email.subject` to the quote-matching sources and widened the note-number column so `1, 2, 3` stays on one line.
- In `AddEmailDialog.tsx`, wrapping `<textarea>` inside `<label htmlFor=...>` caused `dom-accessibility-api` in jsdom to repeat the accessible name; moved `<textarea>` outside `<label>` as a sibling and switched the test query to `getByLabelText`.
- `npm run test` in `client/src/App.test.tsx` needed a `HTMLDialogElement.prototype.showModal`/`close` polyfill in `client/src/test-setup.ts` for jsdom.

### 4. Connections graph

**Date:** 1 January 2027

**Prompt:** Implement Phase 4 (connections graph, accessibility and small screens), review the whole app, and verify routing number `044000037` shows both Northgate accounts.

**Done without help:**

- Added `client/src/features/connections/layout.ts` with deterministic d3-force layout, cloned graph inputs, collision spacing, and support for prior positions. Added a captured seed graph fixture and tests for stable positions, non-overlap, input immutability, and retained positions.
- Replaced the Connections placeholder with the React SVG graph, d3-zoom lifecycle and direct transform updates, zoom controls, legend, selected-node panel, relationship and email links, hide-company filtering, URL-backed `?node=` selection, Escape clearing, and list view. Added loading, error/retry, and empty states.
- Added responsive Connections styles and adjusted app focus behavior, skip-link targeting, email detail focus, reduced-motion note scrolling, and automatic text direction for mixed Hebrew/English content.
- Added Connections route tests for routing-number selection and both account relationships/email links, Escape, hidden company edges, URL loading, keyboard list selection, and graph states. Extended app accessibility tests for skip link, filters, dialog, notes, reduced motion, and mixed Hebrew/English text.
- Reviewed Inbox, email detail, and Connections at 360, 768, 1024, and 1440 CSS pixels in the browser. Each had no horizontal overflow. At 360px, Connections keeps the graph and controls within the viewport and offers list view; dark mode was checked. The 360px layout also exercises the narrow viewport produced by 200% zoom on a 720px-wide display.
- Confirmed the live graph selection for `account:routing:044000037` lists account endings 6621 and 9902 and links to emails `NS-4471` and `NS-4188`.
- Ran `npm run typecheck && npm test && npm run build`: typecheck passed, all 15 test files and 132 tests passed, and Vite production build completed.

**What went wrong / noticed:**

- The seed mailbox has no Hebrew sample email. Added a mixed Hebrew/English UI test to check automatic text direction without changing seed data.
- A jsdom pointer click through d3-zoom did not provide the event view required by d3; graph selection is covered with keyboard activation in tests and was confirmed in the live browser.

### 5. Live check and documentation

**Date:** 1 January 2027

**Prompt:** Implement Phase 5 (live-model check, real run, README, PROCESS, checklist, fresh clone).

**Done without help:**

- Found the key in `.env.local` (not `.env`, which the server scripts read), copied it to `.env`, and added `.env.local` to `.gitignore`.
- Ran `npm run eval -- --only E001,E004,E010` (1 of 3 met), then the full evaluation. The first full run hit the foreground timeout after E009. With two edits to `server/src/pipeline/prompts.ts`, the complete full run met 8 of 10 expectations with `groq openai/gpt-oss-120b`. Edits clarified risk levels and tags for misconduct reports, veiled threats, credential requests and evidence destruction, and asked for separate routing-number and invoice-reference entities plus `discloses_to` relationships. No seed names were added and `data/golden_expectations.json` was not changed.
- Remaining two mismatches, explained not patched: E001 missed the `secrecy-request` tag and E005 missed the `evidence-destruction` tag, although the E005 rationale itself says the message asked to be deleted. Both passed in the earlier run with the same prompts, so tag selection varies between calls.
- Real run: moved `data/mailbox.db` aside, started the built app, and watched the ten seed emails finish with `pending: 0`. The engine named `openai/gpt-oss-120b`. The first server process was stopped by SIGTERM when its shell ended; restarted it in the background, and E010 had already finished. All ten completed.
- Restart check: `completedAt` values in the database did not change and the log showed no new model calls. The page recovered after reload from a server-stopped error.
- Wrong-key check: set a wrong `GROQ_API_KEY`, restarted, and analyzed E004 again. The API marked it `degraded`, the engine note became unavailable with reason `Provider rejected the API key`, and the screen showed "Provider rejected the API key, so built-in rules judged the risk. Check this one yourself or analyze it again." and "Read by the built-in rules because Provider rejected the API key."
- Network-failure check: pointed `LLM_BASE_URL` at an unreachable local address and reanalyzed E009. It ended `degraded` with `fetch failed`, and the queue returned to `pending: 0`.
- Added `docs/screenshots/detail.png` and `docs/screenshots/graph.png`; screenshots were taken at a 1200px viewport because the capture cropped a wider window. Filled the README sections, including the live check, limits, next steps and time spent. Ran typecheck, tests (132 passed), build, contrast check, rules evaluation (10 of 10) and fresh-clone checks in `/tmp/mri-fresh` without `.env`.

**What went wrong / noticed:**

- The key file did not match the path the app reads; `.env.local` was present and `.env` was missing.
- Tag output from the model was not fully stable across identical runs, so the fixed expectations cannot all be met every time.
- The fresh clone inherited `PORT=49168` from the shell; tests of default ports used `env -u PORT`.
- The first fresh-clone dev check was done before the final README, PROCESS and prompt changes; the clone was repeated after the final commit.
- Filled the remaining documentation placeholders and opened a pull request for Phase 5.

### 6. Review fixes

**Date:** 1 January 2027

**Prompt:** Fix PDF attachment extraction and the prompt-injection risk floor. Make the review role and the 2.5-hour time honest in PROCESS and README. Recapture the detail screenshot without the Freebuff badge. Remove the `as never` graph type cast.

**Done without help:**

- Changed `server/src/ingest/mail.ts` so PDF attachments inside `.eml` files use the existing `textFromPdf` extractor. A corrupt PDF attachment leaves its text empty instead of failing the whole email.
- Changed `server/src/pipeline/analyze.ts` and `server/src/pipeline/finalize.ts` to check the raw subject, body and attachment text for the existing prompt-injection cue. The model path now gets at least medium risk and the `prompt-injection` tag even when the model leaves the tag out.
- Changed `server/src/db/repo.ts` to type graph rows from `GraphNode` and remove the `as never` cast. Formatted the graph query for review.
- Added `server/test/review-fixes.test.ts` (3 tests): PDF attachment text, prompt-injection floor when the model omits the tag, and prompt injection in attachment text.
- Recaptured `docs/screenshots/detail.png` without the capture-tool badge.
- Updated README and PROCESS with the honest review role, estimated time and the new checks.

**What went wrong / noticed:**

- The `.eml` PDF attachment gap was noticed in Phase 1 and left open. `fixtures/expected.json` had a text check for it, but the existing test only checked attachment filenames. The new test checks the extracted text.
- On the normal model path, the prompt-injection floor used to depend on the model returning the tag. Only the rules fallback checked the text in code.
- This work changed files under `server/src/pipeline/` that `AGENTS.md` marks protected. Amy asked for these fixes directly after a review.

## Where a person stepped in

- Amy supplied the Groq key in `.env.local` for the live check.
- Amy asked for a final gap check against the brief and for a pull request.
- Amy corrected the documentation and presentation: she replaced a guessed 6-hour figure with a 2.5-hour estimate, asked for a README rewrite with screenshots and architecture diagrams, and rejected the first diagrams because arrows did not render, text overflowed and padding was bad.
- After a review, Amy directed the code and documentation fixes in phase 6: PDF attachment extraction, the code-side prompt-injection floor, the `as never` type fix, an honest review role, a clean screenshot and the estimated time label.

## What I would do differently

- Record phase start and end times as the work happens. The README time is an estimate because these were not recorded.
- Put the key in `.env` from the start, since that is the file the server reads.
- Run the live evaluation twice before writing the score, so the tag variation between identical calls is visible sooner.
