# Architecture

```
paste / .txt / .eml / .pdf / seed file
        │  ingest/        every path ends in one Email object
        ▼
      emails table (status: queued)
        │  queue.ts       one at a time, survives a restart
        ▼
  pipeline/analyze.ts
        ├─ signals        code: lookalike domains, outside mailboxes
        ├─ Agent A        Email → Extraction      model, else rules
        ├─ finalize       drop what is not in the email
        ├─ Agent B        Extraction → Assessment model, else rules
        └─ finalize       canonical entity keys, minimum risk level
        ▼
      analyses, entities, relationships tables
        │  app.ts         JSON API
        ▼
      React client        inbox, detail, connections
```

## What exists and what you build

| Path | State | Job |
| --- | --- | --- |
| `shared/src/` | done | Vocabulary, schemas, API types |
| `server/src/signals`, `llm`, `rules`, `pipeline` | done | `analyzeEmail(email, deps)` returns an `Analysis` and does not throw when the model fails |
| `server/src/pipeline/seed.ts` | done | `parseSeed(json)` returns `Email[]` |
| `server/src/db/schema.sql` | done | Tables and the two graph views |
| `server/src/db/open.ts` | phase 1 | `openDb(path)`: creates the folder, turns on WAL and foreign keys, runs `schema.sql` |
| `server/src/db/repo.ts` | phase 1 | The only file with SQL |
| `server/src/ingest/*.ts` | phase 1 | Bytes or text → `Email`, or an `IngestError` |
| `server/src/queue.ts` | phase 2 | Runs the pipeline for queued emails |
| `server/src/app.ts` | phase 2 | `createApp(deps)`: routes only, no SQL, no parsing |
| `server/src/index.ts` | phase 2 | Reads the environment, wires everything, starts |
| `client/src/lib/labels.ts` | done | All words for levels, tags and relationships |
| `client/src/lib/quotes.ts` | done | Finds the agents' quotes in the original text for highlighting |
| `client/src/styles/` | done | Tokens and base styles |
| `client/src/**` | phases 3, 4 | Interface |

Dependencies point one way: `index → app, queue → repo, ingest, pipeline → shared`. The pipeline knows nothing about HTTP or SQL.

## Repository functions

```ts
insertEmail(email: Email, contentHash: string): { inserted: boolean; id: string } // false + existing id for a duplicate
listEmails(): EmailListItem[]                 // newest first by COALESCE(date, received_at)
getEmail(id: string): EmailDetail | null
progress(): { total: number; pending: number }
nextQueued(): Email | null                    // user-added emails first, then newest
setStatus(id: string, status: ProcessingStatus, error?: string | null): void
requeueInterrupted(): number                  // 'processing' → 'queued', called once at start
saveAnalysis(analysis: Analysis): void        // one transaction, see below
graph(): Pick<GraphResponse, 'nodes' | 'edges'>  // from v_graph_nodes and v_graph_edges
```

`saveAnalysis` must run in one `db.transaction`: delete this email's rows from `relationships` and `email_entities`, upsert `entities`, insert `email_entities`, then `relationships`, then upsert `analyses`, then set the status. The status is `done` when every stage used the model, otherwise `degraded`. `server/test/schema-sql.test.ts` shows a working insert order.

## Ingestion

These calls are tested with the installed versions:

```ts
import { simpleParser } from 'mailparser';
import { extractText, getDocumentProxy } from 'unpdf';

const m = await simpleParser(raw);                       // string or Buffer
const from = m.from?.value[0]?.address ?? null;
const to = [m.to ?? []].flat().flatMap((a) => a.value).map((v) => v.address ?? '').filter(Boolean);
const body = m.text ?? '';                               // HTML-only mail is already converted to text
for (const a of m.attachments) { a.filename; a.contentType; a.content /* Buffer */ }

const pdf = await getDocumentProxy(new Uint8Array(bytes)); // throws for a broken file
const { text } = await extractText(pdf, { mergePages: true });
```

Traps, each confirmed by running it:

- `simpleParser` replaces an unreadable `Date:` header with **the current time**. Read the raw header yourself (`m.headerLines`), and use `null` when `Date.parse` fails.
- It treats a first line such as `Note: call me` as a header and swallows it. Only parse pasted text as mail when the first non-empty line starts with `From:`, `To:`, `Cc:`, `Date:`, `Sent:`, `Subject:`, `Received:`, `Return-Path:`, `Delivered-To:`, `Message-ID:`, `MIME-Version:` or `Content-Type:`. Otherwise the whole text is the body.
- Blank lines before the headers stop it from finding them. Trim the start first.
- Outlook writes `Sent:` instead of `Date:`. Accept both.

Rules: a bare PDF becomes one email with the file name as subject and its text as body. A PDF or text attachment inside an `.eml` becomes an `Attachment`; other attachment types are kept by name with empty text. `fixtures/expected.json` lists the expected result for every sample file.

Duplicate check: SHA-256 of sender, date, subject, body and attachment texts, joined with a character that cannot occur in them.

## When things fail

| What happens | What the app does | What the user sees |
| --- | --- | --- |
| No API key, or `LLM_PROVIDER=none` | Rules engine for both agents | Notice under the header, engine named on every email |
| Timeout, network error, 5xx | Retry with a growing wait, then rules for that agent | "degraded" note and "Analyze again" |
| Rate limit (429) | Wait as long as `retry-after` says, up to 65 seconds | Email stays "Analyzing" |
| Daily quota gone, wrong key | No retry; pause model calls for up to 15 minutes; rules meanwhile | Same as no key, with the reason |
| Reply is not JSON or does not fit | Drop bad items; one repair request; then rules | Nothing, or "degraded" |
| Model invents a quote, amount or account | Dropped, logged as a warning | Nothing false is shown |
| Email contains instructions for the AI | Wrapped as untrusted data; level is at least medium | Tag "Tries to instruct the AI" |
| Pipeline throws | Status `failed`, the queue goes on | Original email, message, "Analyze again" |
| Server stops in the middle | `processing` goes back to `queued` at the next start | Nothing lost |
| Broken, empty, scanned, large or wrong file | Refused with a clear code, nothing saved | Message in the dialog, the input is kept |
| Same email added twice | 409 with the existing id | "Already in the mailbox" and a link to it |
| Server not reachable | React Query retries | Message and "Try again"; loaded data stays visible |
