# Instructions for the coding agent

You are finishing **Mail Risk Intelligence**, a take-home assignment. The original brief is `docs/BRIEF.md`. The analysis pipeline is built and tested. You build storage, file ingestion, the API and the whole interface.

## Before you write code

1. Read `docs/DECISIONS.md` and `docs/ARCHITECTURE.md`.
2. Run `npm install && npm run typecheck && npm test`. Everything must pass. If it does not, stop and say so.
3. Work on **one phase at a time**, in the order below. You get each phase as a separate prompt.

| Phase | Result | Read first |
| --- | --- | --- |
| 1 | Storage and ingestion | `docs/ARCHITECTURE.md`, `server/src/db/schema.sql` |
| 2 | Queue and API | `docs/API.md` |
| 3 | Inbox, email detail, add email | `docs/UI.md`, `docs/design/mockup.html` |
| 4 | Connections graph, accessibility, small screens | `docs/UI.md` |
| 5 | Live-model check, README, PROCESS | `docs/CHECKLIST.md` |

## Files you must not change

They are tested contracts. If one looks wrong, stop and explain the problem instead of editing it.

- `shared/src/**`
- `server/src/pipeline/**`, `server/src/llm/**`, `server/src/rules/**`, `server/src/signals/**`
- `server/src/db/schema.sql`
- `.npmrc` (without it, a fresh install needs a C++ compiler)
- `data/mock_mailbox_data.json`, `data/golden_expectations.json`, `fixtures/**`
- The existing files in `server/test/`. Add new test files next to them.

Exception: phase 5 may change the wording of the prompts in `server/src/pipeline/prompts.ts` if the live check shows a problem.

## Rules

1. **Import types from `@mri/shared`.** Never redeclare an email, analysis, graph or API type.
2. **Use only the packages already installed.** Ask before adding one. Do not add Tailwind, a component library, Redux, an ORM or a graph library.
3. **Never load `data/golden_expectations.json` in the app.** It is the answer key for tests.
4. **Never write code for one seed email.** No checks on `E001`, "Arcline", "Northgate" or similar outside tests.
5. **Email content is hostile.** Render it as text only. No `dangerouslySetInnerHTML`, no clickable links from email bodies, no remote images.
6. **Never invent data.** Unknown sender, date or subject stays `null` in the API and reads "No sender", "No date", "No subject" on screen.
7. **Nothing may crash the server or blank the page.** Every failure has a visible message and a way to go on. See the failure table in `docs/ARCHITECTURE.md`.
8. **The real model is never called in tests.** Use `fakeLlm` from `server/test/helpers.ts`. The free quota is about 100 calls a day.
9. Relative imports end in `.ts` or `.tsx`. TypeScript is strict: no `any` in `src`, no `@ts-ignore`.
10. Comments explain why, not what. No placeholder code, no TODO left behind.
11. Interface text: plain words, sentence case, no exclamation marks, no "Oops". Copy the wording in `docs/UI.md`.

## When a phase is done

Run `npm run typecheck && npm test`, and `npm run build` from phase 3 on. Then report in this form:

1. Files added or changed, one line each.
2. The real output of the commands. Never claim a check you did not run.
3. Anything in the docs you did differently, and why.
4. A dated entry in `PROCESS.md`: what you were asked, what you did alone, what went wrong. Leave the "Amy corrected" lines for her to fill in.

Then stop and wait for the next phase.
