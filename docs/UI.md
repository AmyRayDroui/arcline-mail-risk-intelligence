# Interface

Open `docs/design/mockup.html` in a browser. It shows every screen and state, on wide and narrow windows, in light and dark. Screenshots are in `docs/design/screens/`. Match its layout and spacing; write your own components and CSS Modules instead of copying its single style sheet.

## Principles

1. **Verdict first, proof next to it.** The level and its reason are at the top. The original email follows, with the sentences the agents relied on highlighted like marker pen on paper, and numbered notes beside them. This is the one bold element; everything else stays quiet.
2. **Text is always neutral.** Risk colours fill shapes and backgrounds, never letters. A level is always colour, bars and a word together.
3. **Say who judged.** Every result names its engine: the model, or the built-in rules and why.

All values come from `client/src/styles/tokens.css`. No hex colours or pixel spacing elsewhere, apart from 1px lines. After changing a token run `node docs/design/contrast.mjs`.

## Routes

| Path | Screen |
| --- | --- |
| `/` | Inbox. From 821px up, the first email is shown beside the list |
| `/emails/:id` | Inbox and detail side by side; on narrow screens only the detail, with "Back to inbox" |
| `/connections` and `/connections?node=<key>` | Graph, with a node selected |

The browser's back button must work everywhere. Search and filter live in the URL (`?q=&level=`).

## Components

| Component | Notes |
| --- | --- |
| `RiskBadge` | Three bars and a word. While pending: the word "Analyzing", no bars |
| `InboxList` | Sender, date, subject (two lines at most), badge. Rows are links. The current row has `aria-current="true"` |
| `InboxFilters` | Search in sender and subject; level buttons with counts and `aria-pressed` |
| `Verdict` | Level, rationale, tags. If `raisedFrom` is set: "The model rated this low. It was raised because the sender's domain imitates arcline.com." Take the reason from `signals` or the tags. Next to the rationale, list each stored `assessment.evidence` quote with its source: "Subject", "Email body", or "Attachment: filename" |
| `AnnotatedText` | Highlights `notablePassages`. Use `splitByQuotes` from `client/src/lib/quotes.ts` (done, tested). A quote that is not found is still listed in the notes |
| `MarginNotes` | Notes with the same reason share one line ("1, 2"). Hover or focus on a note outlines its highlight. Click scrolls to it |
| `FactList` | `meaning` and `value`. Then the asks, with deadlines |
| `ConnectionList` | Sentences from `RELATION_PHRASE`, with the `ASSERTION_NOTE` in brackets. Entities grouped with `ENTITY_GROUP`. Each entity links to `/connections?node=…` |
| `EngineNote` | "Read by gpt-oss-120b." or "Read by the built-in rules because …" with "Analyze again" |
| `AddEmailDialog` | Native `<dialog>`: paste field, file button, drag and drop. Errors appear inside, and the input is kept |
| `ConnectionsGraph`, `NodePanel` | See below |

Show addresses in full, never shortened in the middle: a lookalike domain hides exactly there. Dates: "4 June 2026, 11:20 UTC" in the detail, "4 Jun" in the list. Email text gets `dir="auto"` and `white-space: pre-wrap`.

## States and wording

| State | Text | Action |
| --- | --- | --- |
| List loading | Six grey row shapes, `aria-busy` | |
| Mailbox being analyzed | Analyzing 3 of 10 emails. You can open any email now. | |
| Mailbox empty | The mailbox is empty. Add an email to see who is involved and whether it looks risky. | Add email |
| No match | No emails match "voucher" with low risk. | Clear filters |
| Email pending | This email is being analyzed. The original is below. | |
| Degraded | The AI model did not answer in time, so built-in rules judged the risk. Check this one yourself or analyze it again. (Use the real reason.) | Analyze again |
| Failed | This email could not be analyzed. The original is still shown below. | Analyze again |
| Unknown id | This email is not in the mailbox. | Back to inbox |
| Server down | Cannot reach the server. Check that it is running, then try again. | Try again |
| Graph empty | No connections yet. They appear once emails have been analyzed. | |
| Scanned PDF | scan.pdf has no readable text. It may be a scan. Paste the text instead. | |
| Wrong type | Only .txt, .eml and .pdf files can be added. | |
| Too large | The file is larger than 5 MB. | |
| Duplicate | This email is already in the mailbox. | Open it |

After adding an email, go to its page and announce "Email added" in an `aria-live="polite"` region.

## Connections graph

- `d3-force` computes positions, React draws SVG. Run the simulation to the end before the first paint (about 300 ticks), so nothing jumps. Keep positions when data refreshes.
- Shape is the entity type: circle person, square organization, hexagon account, diamond amount, page document, triangle location. Fill is the highest risk level among its emails. Size grows with `degree`, up to a limit.
- Lines: solid stated, dashed inferred, dotted alleged. The legend explains shapes and lines.
- Selecting a node keeps it and its neighbours at full strength and fades the rest. `NodePanel` lists its connections as sentences and links to its emails.
- `d3-zoom`: wheel, pinch and drag, scale 0.3 to 4. Buttons "Zoom in", "Zoom out", "Fit". A click without movement selects; a drag does not.
- "Hide Arcline" removes the company's own node (`companyKey`), which links to almost everything. Use the node's name in the button; leave the button out when `companyKey` is null.
- Labels have an outline in the background colour. At small scale show labels only for the selected group and the ten most connected nodes.
- **Keyboard:** each node is focusable (`tabIndex`, `role="button"`, a label such as "Northgate Suppliers, organization, high risk, 9 connections"). Enter selects, Escape clears.
- **List view:** a "Show as list" switch gives the same content as a table of entities sorted by risk, then connections. It is the accessible route and the practical one on a phone.
- On narrow screens the graph is 52% of the height, starts centred on the most connected high-risk group, and the panel sits below it. The page must still scroll: one finger scrolls, two fingers move the graph.

## Layout and access

- Up to 820px one column; up to 1180px notes below the email; above that notes beside it. Check at 360, 768, 1024 and 1440px. No sideways scrolling at any width.
- Touch targets at least 44px high. The filter buttons may be 36px.
- Landmarks: `header`, `nav`, `main`; one `h1` per page; a "Skip to content" link first.
- When the route changes, focus moves to the page heading. When the dialog closes, focus returns to the button that opened it.
- Visible focus everywhere. Respect `prefers-reduced-motion`.
