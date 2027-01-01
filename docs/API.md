# API

JSON everywhere. Types are in `shared/src/api.ts`. Errors always have the shape `{ "error": { "code", "message", "details"? } }`, and `message` is a sentence that can be shown to the user.

| Method and path | Request | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/health` | | `200 { ok: true }` | |
| `GET /api/emails` | | `200 EmailListResponse` | |
| `GET /api/emails/:id` | | `200 EmailDetail` | 404 `NOT_FOUND` |
| `POST /api/emails` | `{ "text": string }` | `201 EmailListItem`, `Location` header | 400 `VALIDATION`, 409 `DUPLICATE`, 422 `NO_TEXT_FOUND` |
| `POST /api/emails/upload` | multipart, field `file` | `201 EmailListItem`, `Location` header | 400, 409, 413 `FILE_TOO_LARGE`, 415 `UNSUPPORTED_FILE`, 422 |
| `POST /api/emails/:id/reanalyze` | | `202 EmailListItem`, status `queued` | 404 |
| `GET /api/graph` | | `200 GraphResponse` | |

Messages for the user (`<file>` is the file name):

| Code | Message |
| --- | --- |
| `VALIDATION` | Paste the text of an email first. (Upload: Choose a file first.) |
| `NO_TEXT_FOUND`, PDF | <file> has no readable text. It may be a scan. Paste the text instead. |
| `NO_TEXT_FOUND`, other | <file> has no readable text. (Paste: There is no readable text.) |
| `UNSUPPORTED_FILE` | Only .txt, .eml and .pdf files can be added. |
| `FILE_TOO_LARGE` | The file is larger than 5 MB. |
| `DUPLICATE` | This email is already in the mailbox. |
| `NOT_FOUND` | This email is not in the mailbox. |
| `INTERNAL` | Something went wrong on the server. Try again. |

Details:

- Adding an email returns at once with status `queued`. The client polls `GET /api/emails` every 2 seconds while `progress.pending > 0`, then stops.
- `DUPLICATE` carries `details: { id }` of the existing email.
- Limits: 5 MB per file, 200,000 characters per paste. Accept by extension (`.txt`, `.eml`, `.pdf`). A `.pdf` must also start with `%PDF`; if it does not, or cannot be read, answer 422 `NO_TEXT_FOUND`.
- `multer` with memory storage. Its size error has `code === 'LIMIT_FILE_SIZE'`.
- Unknown `/api/*` paths return a JSON 404, not HTML. Unexpected errors return 500 `INTERNAL` with a general message; the stack goes to the server log only.
- `engine` in the list response comes from `llmFromEnv` and `llmPause()`: `available` is false when there is no client or model calls are paused, and `note` gives the reason.
- `companyKey` in the graph response: `entityKey({ type: 'organization', name: COMPANY_NAME, identifier: null })` if that node exists, else `null`.
- New ids: `crypto.randomUUID()`.
- When `client/dist` exists, the server also serves the built client, with `index.html` for non-API paths. `npm run build && npm start` then needs one port.

Example of one relationship inside `EmailDetail.analysis.assessment`:

```json
{ "fromKey": "account:9902", "type": "replaces_account", "toKey": "account:6621", "assertion": "stated", "label": null }
```
