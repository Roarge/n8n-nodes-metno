# ROA-67 acceptance tests: requests for several input items at least 200 ms apart

Files: `spacing.feature` (the scenarios of criteria 1 to 3, in that order, as the issue gives them) and `spacing.steps.mts` (their step definitions). The Background step (from ROA-11) stands for the issue's usable credential. There are no unit tests.

## How the node is run

- Everything `test/acceptance/ROA-11/README.md` fixes about finding, setting up and running the node still holds: the fake execution context, the HTTP helpers, how parameters are set and how items are counted. Continue On Fail is off. No new file, export or signature is required. The node is found from `package.json` as before.
- "MET answers with" a file: the file's bytes with the status and headers of its `.meta.json`, gzip-compressed because all three recordings have `content-encoding: gzip`. "First" and "second" request mean the order in which requests are sent. Criterion 3 gives every request the same answer.

## Time

- The node's `execute` is called on vitest's fake clock, starting at 0 ms, with `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval`, `Date` and `performance` faked. `setImmediate` is real. This is the same as ROA-8: wait with `sleep` from `n8n-workflow` and measure with `Date.now()`.
- The start of a request is `Date.now()` when `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is called. A request is waiting for an answer from that call until the helper's promise resolves. An answer `0 ms after it starts` resolves at once, with no timer. `700 ms` resolves through a fake `setTimeout` of 700 ms.
- The clock moves on in steps of 1 ms, with real event-loop turns in between, until `execute` settles. It must settle within 10 s on the clock. Real async work, such as decompressing a body, can let the clock move on a few ms. So the first request must be sent before the node waits for any timer or real I/O.

## What is read

- Criterion 1: exactly two requests. The first starts at 0 ms. The second starts at least 200 ms after the first. Exactly two items, and item 1 has `json.data` `toStrictEqual` to the parsed `lf-complete-bergen.json` and item 2 to the parsed `lf-complete-tokyo.json`.
- Criterion 2: exactly two requests, the second starting at 700 ms or later, and never more than one request waiting for an answer at once.
- Criterion 3: exactly one request, starting at 0 ms, and exactly one item with `json.data` `toStrictEqual` to the parsed `lf-compact-bergen.json`.

## Step texts

All step files are loaded for every feature.

- Shared steps reused unchanged: `the MET Norway Weather node with Resource ...`, `two input items, ...`, `exactly two requests are sent` and `the node outputs exactly two items, in input order` (ROA-11), `exactly one request is sent` (ROA-7 and ROA-8), and `the first request starts at 0 ms`, `the second request starts no earlier than 700 ms` and `at no moment are two requests waiting for an answer` (ROA-8). For the ROA-8 steps, the runner fills `state.roa8` with the sent requests and their `start`, `mostWaiting`, and one `paths` entry for each input item.
- `the node runs` is also defined by ROA-11 and, with priority 1, by ROA-21. It is defined here with priority 2. Outside these scenarios it does exactly what the ROA-21 definition does: real clock, answers at once, Continue On Fail from `state.roa21`, else off.
