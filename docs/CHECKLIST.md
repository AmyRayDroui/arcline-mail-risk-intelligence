# Final checklist

Tick a line only after doing it. Each one maps to something the brief grades.

## Runs for a stranger

- [ ] Fresh clone, no `.env`: `npm install && npm run dev` shows ten emails with risk levels
- [ ] `npm run build && npm start` works on one port
- [ ] With a Groq key: emails move from "Analyzing" to a level, engine note names the model
- [ ] Restarting keeps all results and makes no new model calls
- [ ] `npm run typecheck`, `npm test`, `npm run build` all pass

## Brief

- [ ] Inbox: sender, subject, date, coloured risk badge
- [ ] Paste, `.txt`, `.eml` and `.pdf` all go through the same pipeline
- [ ] Every file in `fixtures/` behaves as `fixtures/expected.json` says
- [ ] Detail: original, extraction, risk rationale, entities and relationships
- [ ] Graph: pan, zoom, click a node to see its connections, across all emails
- [ ] Selecting routing number 044000037 shows accounts 6621 and 9902 and both invoices

## Failure

- [ ] Wrong key: app works on rules and says why
- [ ] Wi-Fi off during analysis: the email ends as "degraded", the queue goes on
- [ ] Server stopped while the page is open: message, and it recovers
- [ ] `mail-with-only-html.eml` runs no script and loads no image
- [ ] The link in E008 is not clickable

## Interface

- [ ] 360, 768, 1024, 1440px: nothing cut off, no sideways scrolling
- [ ] Everything can be reached and used with the keyboard only, including the graph
- [ ] Light and dark; `node docs/design/contrast.mjs` passes
- [ ] The Hebrew email reads right to left

## Before sending

- [ ] README has no "TODO" left; every command in it was run
- [ ] PROCESS.md is true, in Amy's words, with real corrections
- [ ] Hours spent are the real hours
- [ ] No `.env`, key, database file or `node_modules` in the repo: `git status --ignored`
- [ ] Amy can explain every row of `docs/DECISIONS.md`
