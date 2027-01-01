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

<!-- The building agent writes the facts, Amy writes the corrections -->

### 2. Queue and API

### 3. Inbox and email detail

### 4. Connections graph

### 5. Live check and documentation

## Where a person stepped in

<!-- Amy: the two or three corrections that mattered most, with the prompt you used -->

## What I would do differently

<!-- Amy -->
