# Mail Risk Intelligence

A small full-stack app for a compliance team. It reads incoming email, extracts who is involved and what they want, rates the risk with reasons, and shows how people, companies and bank accounts connect across all emails.

It works with no API key. With a free Groq key, two chained model agents do the analysis; when the model is unavailable or fails, built-in rules take over and the screen says so.

## Screenshots

| Email detail | Connections graph |
| --- | --- |
| ![Email detail view with risk verdict, highlighted email text and margin notes](docs/screenshots/detail.png) | ![Connections graph showing Northgate accounts and related invoices](docs/screenshots/graph.png) |

The detail view shows the verdict, the rationale and tags first, then the original email with risky sentences highlighted and numbered notes beside them. The connections graph aggregates entities and relationships from every analyzed email. Selecting routing number `044000037` shows both Northgate accounts and links to invoices `NS-4471` and `NS-4188`.

## What is included

- **Mailbox:** list with sender, subject, date and a colour-coded risk badge; search and filter by risk. Add a new email by pasting raw text or uploading a `.txt`, `.eml` or `.pdf` file. PDF attachments inside `.eml` files are also read. Duplicate emails are detected by hash and linked to the existing copy.
- **Two-agent pipeline:** Agent A extracts facts, dates, amounts, accounts, asks and verbatim risky passages. Agent B sees only Agent A's output and produces the risk level, rationale, tags, entities and relationships.
- **Safeguards in code:** quotes, amounts and accounts are checked against the original email; lookalike domains are flagged; the full email and attachments are checked for instructions aimed at the AI, so that floor does not depend on the model tag; the same entity gets the same key across emails; relationships are marked `stated`, `alleged` or `inferred`; code can raise a risk level but never lower it.
- **Persistence:** emails, analyses, entities and relationships are stored in SQLite. Results survive a restart and are not analyzed again.
- **Interface:** inbox, email detail, add-email dialog, and a bonus interactive connections graph with pan, zoom, node selection, keyboard use, list view and dark mode. Usable down to a 360px viewport.
- **Failure handling:** missing key, wrong key, timeout, rate limit, bad model output, bad file, duplicate email, server restart mid-analysis and server-down states all have visible messages and fallbacks.
- **Tests and checks:** 135 tests across server and client; type check, production build, contrast check, rules evaluation and live-model evaluation.

## Run it

Needs Node 22.12 or newer. No API key is required.

```bash
npm install
npm run dev        # http://localhost:5173
```

Without a key the app uses its built-in rules and says so on screen. To use a model:

```bash
cp .env.example .env    # add a free GROQ_API_KEY from https://console.groq.com/keys
npm run dev
```

`openai/gpt-oss-120b` is the default Groq model. Gemini and Ollama work through the same client by changing `.env` (see `.env.example`).

On Groq's free plan, the first ten emails take about five minutes because the app stays under the per-minute limit. They fill in one by one, and you can use the app while they run.

If the model call fails, times out or returns unusable output, the rules engine replaces only the failed agent. The email is marked `degraded`, and the screen gives the reason. The queue continues with the next email.

| Command | What it does |
| --- | --- |
| `npm run dev` | Server and Vite client for development |
| `npm test` | All tests, no network |
| `npm run typecheck` | TypeScript across shared, server and client |
| `npm run build && npm start` | Built app on http://localhost:3001 |
| `npm run eval -- --rules` | Compares the rules with the expected seed results |
| `npm run eval -- --only E001,E004,E010` | Compares the real model on a few emails |
| `node docs/design/contrast.mjs` | Checks light and dark colour contrast |

To start over, stop the app and delete `data/mailbox.db`.

## Architecture

![System architecture diagram](docs/diagrams/architecture.svg)

Seed emails, pasted text and uploaded files all become the same `Email` object. A single queue analyzes one email at a time, saves the result in SQLite, and the Express API serves the React client. The model provider is optional; the rules engine can replace either agent without stopping the queue.

### How one email is analyzed

![Two-agent analysis pipeline diagram](docs/diagrams/pipeline.svg)

- **Agent A — Extraction:** turns the email into structured facts and copies risky sentences word for word. Code then drops any quote, amount or account that is not in the original email.
- **Agent B — Risk & Graph:** receives only Agent A's output. It rates the risk and names entities and relationships. Code then gives matching entities matching keys, records whether each relationship is stated, alleged or inferred, and can raise the risk level if the signals require it.
- **Rules fallback:** each agent has its own rules engine with the same output shape. If one agent fails, only that agent falls back. The result stays visible and is marked `degraded` with the reason.
- **Storage:** all results are saved in one transaction. `analyses`, `entities`, `relationships` and the two graph views power the inbox, detail view and connections graph.

More detail: [architecture](docs/ARCHITECTURE.md), [API](docs/API.md), [interface](docs/UI.md), [decisions](docs/DECISIONS.md).

### Project structure

```text
shared/src/          shared types, validation schemas and vocabulary
server/src/
  ingest/            paste, .txt, .eml, .pdf and seed parsing
  signals/           lookalike-domain and outside-mailbox checks
  llm/               OpenAI-compatible client, structured output, retries
  rules/             built-in extraction and risk rules
  pipeline/          Agent A, Agent B, prompts, checks and finalization
  db/                SQLite schema, opening and repository
  queue.ts           one-at-a-time processing queue
  app.ts             Express routes
  scripts/           evaluation and golden-result scripts
client/src/
  api/               typed fetch client and React Query hooks
  features/          inbox, detail, add-email and connections graph
  components/        shell, badges, buttons and state messages
  styles/            one token file and base styles
docs/                architecture, API, UI, decisions, checklist and diagrams
docs/screenshots/    real application screenshots
fixtures/            sample `.txt`, `.eml` and `.pdf` files with expectations
```

## Failure handling

| What happens | What the app does |
| --- | --- |
| No API key or `LLM_PROVIDER=none` | Rules engine for both agents; the screen says why |
| Timeout, network error or server error | Retry with a growing wait, then rules for that agent; email marked `degraded` |
| Rate limit | Wait as `retry-after` says, up to 65 seconds; email stays “Analyzing” |
| Daily quota gone or wrong key | Pause model calls for up to 15 minutes and use rules; show the reason |
| Bad or incomplete model JSON | Drop bad items; one repair request; then rules |
| Model invents a quote, amount or account | Drop it and log a warning; nothing false is shown |
| Email contains instructions for the AI | Treat as untrusted data; risk is at least medium; tag it |
| Server stops mid-analysis | Interrupted `processing` emails go back to `queued` on restart |
| Broken, empty, scanned or large file | Refuse with a clear message; keep the user's input |
| Same email added twice | Return 409 with a link to the existing email |
| Server unreachable | Show a message and “Try again”; keep loaded data visible |

## Tests and checks

Run:

```bash
npm run typecheck && npm test && npm run build
node docs/design/contrast.mjs
npm run eval -- --rules
```

The current suite has **16 test files and 135 tests**. It covers ingestion fixtures and edge cases, PDF attachment text, the prompt-injection risk floor, the repository and transaction order, queue behavior, LLM retries and repair, rules, API routes and errors, quote matching, graph layout and selection, keyboard use, state messages, hostile email text, dialog errors and server-down recovery.

## Live model check

On 1 January 2027, `groq` with `openai/gpt-oss-120b` met **8 of 10** expected results on the seed emails with the current prompts. E001 missed the `secrecy-request` tag and E005 missed the `evidence-destruction` tag, although the E005 rationale itself says the message asked to be deleted. Both passed in the earlier run with the same prompts, so tag selection varies between calls. No seed names were added to the prompts and `data/golden_expectations.json` was not changed.

The rules engine gets 10 of 10 on these emails, but its phrases were written while reading them. Run `npm run eval` to repeat the live check; the full output is in `data/eval-latest.json`.

A real run was also checked: all ten emails completed in the built app, a restart changed no completion times and made no new model calls, a wrong key fell back to rules with a visible reason, and an unreachable model address ended as `degraded` while the queue returned to `pending: 0`.

## Decisions and tradeoffs

The full list with reasons is in [docs/DECISIONS.md](docs/DECISIONS.md). The main ones:

- **Groq with `gpt-oss-120b`** as default: free, fast and supports forced JSON-schema output. Gemini and Ollama share the same client and are selected in `.env`.
- **Entities have keys that match across emails.** That is how the graph shows that Northgate's “new bank” has the same routing number as the old one, which no single email reveals.
- **Relationships carry an assertion type.** A whistleblower's claim about a named person must not become a stated fact.
- **Code can raise risk, never lower it.** A lookalike domain or hostile instruction cannot be ignored because the model was fooled.
- **CSS Modules and one token file.** No extra styling runtime or build setup; every colour and space comes from `tokens.css`.
- **SVG graph with `d3-force` and `d3-zoom`.** Around 40 to 200 nodes stay fast, and every node can take keyboard focus.

## Limits

- The rules engine was written while looking at the seed emails. Its results on them say little about new mail.
- Accounts match on their last four digits and people without an address match on name, so two different ones can merge.
- Scanned PDFs are refused; there is no OCR.
- Free model plans may use prompts for training. Do not send real mail through them.
- Tag output from the model varied between identical runs.

## With more time

- Let a reviewer change or override a risk level and record why. A wrong call could then be corrected in place instead of needing a new analysis.
- OCR for scanned PDFs, so scanned invoices and statements can be added without pasting their text.
- A search box and saved views in the graph, useful once a mailbox grows past a few dozen emails.
- Another check on tags and levels. In the live run the model sometimes left out a tag even when its rationale named the evidence, so a second pass or rule fix would make the result steadier.

## Time spent

Estimated time spent: **2.5 hours**. Phase start and end times were not recorded, so this is an estimate.
