# ROA-28 acceptance tests: limit the store, keep timing without bodies and pause after refusals

Files: `limits.feature` (the scenarios of criteria 1 to 9 in order, each with a comment naming its criterion, as the issue gives them) and `limits.steps.mts` (all their steps). There are no unit tests.

Already passing before the change: both scenarios of criterion 6 (the ROA-25/26 store already serves a duplicate in the same execution, and nothing limits size yet) and criterion 9 (a 403 sets no pause today). They guard the behaviour once the limits come in. The second scenario of criterion 6 needs dedupe that does not depend on storing the body.

## What the tests rely on

- The store is read only through `storedEntries(staticData)`, the named export of `nodes/MetNorwayWeather/store.ts`, as `test/acceptance/ROA-25/README.md` fixes it. "N bodies are stored" counts the entries it returns whose `body` is neither `undefined` nor `null`. URLs whose timing is kept without a body may be returned with no body, or not returned at all. Criterion 7 and 8 Givens also read `nextAllowedAt` of the one stored body whose URL has `lat=60.01`.
- The node is found with `test/acceptance/ROA-11/package-loader.mts` and named `MET Norway Weather`. `continueOnFail()` is `false`. Its `'node'` static data is saved with `JSON.stringify` after every run, failed or not, and given back as a fresh `JSON.parse`. Nothing may be kept outside static data between runs.
- Parameters are set by display name, per input item, in the order `Resource`, `Operation`, `Detail`, `Latitude`, `Longitude`, `Altitude`, `Output`, `Alert ID or URL`, with `getNodeParameter(name, itemIndex, fallback?)` giving each item its own values. Forecast runs use `Forecast`, `Get`, `Compact` (criterion 6 first scenario: `Complete`), Longitude `5.3221`, no Altitude, Output `Raw`. Weather Alert runs set only `Weather Alert`, `Get` and `Alert ID or URL`. Latitudes of "N input items, Latitude A to B in steps of S" are written with the decimals of S, such as `60.03`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request and is answered at once with `{ statusCode, statusMessage: '', headers, body }`, `body` a `Buffer`, header names lower case.

## Time

- During a run, `Date`, `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval` and `performance` are vitest fakes, starting at the scenario's time. Whenever a fake timer is pending the clock jumps to it, so the 200 ms spacing of ROA-67 moves the clock on (a run of 199 items ends about 40 s after it starts). `setImmediate` and real I/O are real. Between runs the timers are real.
- Vitest stops a scenario after 5 s of real time. The scenario of criterion 5 sends 201 requests, 199 of them in one run, so the node's work per item must not grow with the size of the store (today each item clones every stored entry through `storedEntries`).

## Answers

- Ordinary answer: status 200, `content-type: application/json`, `date` the fake clock at the request and `expires` 60 s later (both `toUTCString()`), `content-length`, the plain bytes of `lf-compact-bergen.json`. No `last-modified`.
- "a body of N bytes": `lf-complete-bergen.json` with `properties.timeseries` extended by repeating its entries, written with `JSON.stringify` (no whitespace), between N - 500 and N + 706 bytes. Sent uncompressed as the ordinary answer.
- "the recorded response X": status and headers of `X.meta.json`, the body file it names gzip-compressed, `content-encoding: gzip`, `content-length` the compressed length. Criterion 6: a request whose `lat` starts with `60.` gets Bergen, `35.` Tokyo.
- 403, 429, 502 to 504: the status, `content-type` as given, `content-length`, the text as body. No `retry-after`.

## What is read

- "the item succeeds" and every output check: `execute` resolved and its first output holds exactly one item per input item, item k for input item k. `json.data` is compared with `toStrictEqual`. `json.source.fromStore` with `toBe(true)`.
- "the node outputs the body stored at 11:00": `json.data` equals parsed `lf-compact-bergen.json`.
- "the item fails with the message M": `execute` rejected with an error whose `message` is exactly M.
- "an input error whose message is M": the error is a `NodeOperationError` and not a `NodeApiError`, `message` exactly M. Times are `YYYY-MM-DDTHH:MM:SSZ`, with no fractions of a second. In criterion 7 the text after the prefix must be such a time, no earlier than the one given.
- "no request is sent" and "one request is sent": the number of requests in the last run. "N requests have been sent": in all runs of the scenario. Steps that run the node without checking a failure (the setup of criteria 2 to 5, the stored body of criteria 7 and 8, the CAP answer) require the run to resolve. The CAP run must also send exactly one request.
