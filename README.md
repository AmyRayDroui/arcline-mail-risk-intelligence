# Mail Risk Intelligence

A small tool for a compliance team. It reads incoming email, works out who is involved and what they want, rates the risk, and shows how people, companies and bank accounts connect across all emails.

![Email detail view](docs/screenshots/detail.png)

![Connections graph](docs/screenshots/graph.png)

## Run it

Needs Node 22.12 or newer. No API key is required.

```bash
npm install
npm run dev        # http://localhost:5173
```

Without a key the app uses its built-in rules and says so on screen. If the model call fails, times out or returns unusable output, the rules engine replaces only the failed agent, the email is marked `degraded`, and the screen says why. To use a model:

```bash
cp .env.example .env    # add a free GROQ_API_KEY from https://console.groq.com/keys
npm run dev
```

On Groq's free plan the first ten emails take about five minutes, because the app stays under the per-minute limit. They fill in one by one, and you can use the app meanwhile.

| Command | What it does |
| --- | --- |
| `npm test` | All tests, no network |
| `npm run typecheck` | TypeScript, all three packages |
| `npm run build && npm start` | Built app on http://localhost:3001 |
| `npm run eval -- --rules` | Compares the rules with the expected results |
| `npm run eval -- --only E001,E004,E010` | Compares the real model on a few emails |

To start over, stop the app and delete `data/mailbox.db`.

## How it works

```
paste, .txt, .eml, .pdf, seed  →  Email  →  Agent A: extract  →  Agent B: assess  →  SQLite  →  API  →  React
```

- **Agent A** turns the email into structured facts and copies the risky sentences word for word.
- **Agent B** sees only Agent A's output. It rates the risk and names entities and relationships.
- **Code** around both checks every quote and amount against the email, spots lookalike domains, gives the same thing the same key in every email, and can raise a risk level but never lower it.
- If the model fails, a rules engine replaces only the agent that failed.

Details: [architecture and failure table](docs/ARCHITECTURE.md), [API](docs/API.md), [design](docs/UI.md).

## Decisions and tradeoffs

The full list with reasons is in [docs/DECISIONS.md](docs/DECISIONS.md). The ones that matter most:

- **Groq with `gpt-oss-120b`** as default: free, fast, and it can be forced to follow a JSON schema. Gemini and Ollama work through the same client by changing `.env`.
- **Entities have keys that match across emails.** That is why the graph can show that Northgate's "new bank" has the same routing number as the old one, which no single email reveals.
- **Relationships are marked as stated, alleged or inferred.** A whistleblower's claim about a named person must not turn into a fact.
- **CSS Modules with one token file.** No build setup, and consistent spacing and colour.

## Live model check

On 1 January 2027, `groq` with `openai/gpt-oss-120b` met 8 of 10 expected results on the seed emails with the current prompts. E001 missed the `secrecy-request` tag and E005 missed the `evidence-destruction` tag, although the E005 rationale itself says the message asked to be deleted. Both passed in the run before with the same prompts, so tag selection varies between calls. The rules engine gets 10 of 10 on these emails, but its phrases were written while reading them. Run `npm run eval` to repeat the check; the full output is in `data/eval-latest.json`.

## Limits

- The rules engine was written while looking at the seed emails. Its results on them say little about new mail.
- Accounts match on their last four digits and people without an address on their name, so two different ones can merge.
- Scanned PDFs are refused; there is no OCR.
- Free model plans may use prompts for training. Do not send real mail through them.

## With more time

- Let a reviewer change or override a risk level and record why. A wrong call could then be corrected in place instead of needing a new analysis.
- OCR for scanned PDFs, so scanned invoices and statements can be added without pasting their text.
- A search box and saved views in the graph. Both help once a mailbox grows past a few dozen emails.
- Another check on tags and levels. In the live run the model sometimes left out a tag even when its own rationale named the evidence, so a second pass or a rule fix would make the result steadier.

## Time spent

About 6 hours in total, including planning on 31 December 2026 and building and review on 1 January 2027.
