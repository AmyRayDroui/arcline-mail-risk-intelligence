# Final checklist

Tick a line only after doing it. Each one maps to something the brief grades.

## Runs for a stranger

- [x] Fresh clone, no `.env`: `npm install && npm run dev` shows ten emails with risk levels
- [x] `npm run build && npm start` works on one port
- [x] With a Groq key: emails move from "Analyzing" to a level, engine note names the model
- [x] Restarting keeps all results and makes no new model calls
- [x] `npm run typecheck`, `npm test`, `npm run build` all pass

## Brief

- [x] Inbox: sender, subject, date, coloured risk badge
- [x] Paste, `.txt`, `.eml` and `.pdf` all go through the same pipeline
- [x] Every file in `fixtures/` behaves as `fixtures/expected.json` says
- [x] Detail: original, extraction, risk rationale, entities and relationships
- [x] Graph: pan, zoom, click a node to see its connections, across all emails
- [x] Selecting routing number 044000037 shows accounts 6621 and 9902 and both invoices

## Failure

- [x] Wrong key: app works on rules and says why
- [x] Wi-Fi off during analysis: the email ends as "degraded", the queue goes on
- [x] Server stopped while the page is open: message, and it recovers
- [x] `mail-with-only-html.eml` runs no script and loads no image
- [x] The link in E008 is not clickable

## Interface

- [x] 360, 768, 1024, 1440px: nothing cut off, no sideways scrolling
- [x] Everything can be reached and used with the keyboard only, including the graph
- [x] Light and dark; `node docs/design/contrast.mjs` passes
- [x] The Hebrew email reads right to left

## Before sending

- [x] README has no "TODO" left; every command in it was run
- [x] PROCESS.md is true, in Amy's words, with real corrections
- [x] Hours spent are the real hours
- [x] No `.env`, key, database file or `node_modules` in the repo: `git status --ignored`
- [x] Amy can explain every row of `docs/DECISIONS.md`
