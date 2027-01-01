# Decisions

The brief leaves these open. Each has a reason, so it can be defended or changed on purpose.

## Scope

| In | Out, and why |
| --- | --- |
| Everything the brief requires, plus the bonus graph | Accounts and login: the brief says no |
| Paste, `.txt`, `.eml`, `.pdf` | OCR for scanned PDFs: the user is told to paste the text instead |
| Analyze again | Editing or overriding a risk level: valuable, listed as a next step |
| Search and filter by risk | Paging: 10 to 200 emails fit in one list |

If time runs short, cut in this order: dark mode check, graph search box, "Hide company" toggle. Never cut failure handling, tests or the mobile layout.

## Technology

| Choice | Reason |
| --- | --- |
| Node, Express, TypeScript | One language, so server and client share the same types and validation schemas |
| SQLite through `better-sqlite3` | One file, nothing to install, and the graph is a single SQL query |
| Zod | One schema validates the model's reply, produces its JSON Schema and gives the TypeScript type |
| One OpenAI-compatible LLM client | Groq, Gemini and Ollama all accept it; switching is one line in `.env` |
| CSS Modules and a token file | No runtime, no setup; the design stays consistent because every value comes from `tokens.css` |
| React Query | Polling, retry, caching and error states without custom code |
| `d3-force` and `d3-zoom`, drawn as SVG by React | Around 40 to 200 nodes: SVG is fast enough, and each node can take keyboard focus, which canvas cannot do |

## Pipeline

1. **Agent B never sees the email.** The brief says its input is Agent A's output. That makes A's output the bottleneck: a threat that A leaves out is lost. So A must copy the risky sentences word for word into `notablePassages`.
2. **Code checks the model's quotes.** A quote, amount or account that is not in the email is dropped and logged as a warning. This also makes the highlighting in the original email reliable.
3. **Code does what code does better.** Headers are parsed, not guessed. Lookalike domains and personal mailboxes are found by comparison and handed to the agents as `signals`.
4. **Code may raise the risk level, never lower it.** A lookalike domain or an instruction aimed at the AI means at least "medium", even if the model was fooled. `raisedFrom` records it.
5. **Each agent has its own fallback.** If one fails, a rules engine with the same output format replaces only that one. The app works with no key at all, and the screen says which engine produced the result.
6. **A claim is not a fact.** Relationships carry `stated`, `alleged` or `inferred`. E010 accuses a named CFO; the app must not repeat that as true.
7. **The same thing has the same key in every email.** `$47,300.00` and `$47,300` are one node, as are `Meridian` and `Meridian Corp`. That is what makes the graph useful.

Known limits, worth saying openly: accounts are matched by their last four digits, people without an address by name, and the phrase list of the rules engine was written while looking at the ten seed emails, so its 10 out of 10 on them is not a measure of real accuracy.

## Free model limits, checked 31 December 2026

| Provider | Default model | Free limits | Consequence |
| --- | --- | --- | --- |
| Groq (default) | `openai/gpt-oss-120b` | 10 requests a minute, 100 a day, 8,000 tokens a minute | An email takes 2 calls and roughly 4,000 tokens. The first 10 emails take about 5 minutes and a fifth of the day's quota |
| Gemini | `gemini-3.5-flash-lite` | Shown per project in Google AI Studio | Good second choice |
| Ollama | `llama3.1` | None, runs locally | Slow without a GPU, weaker results |
| `none` | rules engine | None | Use this while building the interface |

Many guides still list Groq's older limits of 30 requests a minute and 1,000 or more a day, and Llama models that are no longer free there.

What this means for the code:

- Results are saved. Never re-analyze on restart, and never delete the database during development.
- One email at a time, at least 30 seconds apart on Groq (`gapMs`). An email the user adds goes ahead of waiting seed emails.
- Free tiers may use prompts to improve their products. Fine for this fictional data; the README must say it is not fine for real mail.
