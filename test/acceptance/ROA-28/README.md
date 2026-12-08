# ROA-28 acceptance tests: limit the store, keep timing without bodies, pause after refusals

Files: `limits.feature` (the scenarios of criteria 1 to 9 in order, each with a comment naming its criterion) and `limits.steps.mts` (all their steps). No unit tests. Criterion 9 may already pass before the change.

## What the tests rely on

- The store is read only through `storedEntries(staticData)`, the named export of `nodes/MetNorwayWeather/store.ts`, as `test/acceptance/ROA-25/README.md` describes. "N bodies are stored": the number of returned entries whose `body` is neither `undefined` nor `null`. An entry that keeps only timing must have no `body` (absent, `undefined` or `null`) or must not be returned.
- The node is found with `test/acceptance/ROA-11/package-loader.mts` and named `MET Norway Weather`. One node per scenario, whose own static data (`getWorkflowStaticData('node')`) is saved with `JSON.stringify` after each run, failed or not, and given back as a fresh `JSON.parse`. Nothing may be kept outside static data between runs. `continueOnFail()` is false.
- Parameters are set by display name in the order `Resource`, `Operation`, `Detail`, `Latitude`, `Longitude`, `Altitude`, `Output`, `Alert ID or URL`, as ROA-26 and ROA-27 do. Output is set to `Raw` when a parameter named `Output` is shown. Forecast runs: `Forecast`, `Get`, `Compact` (criterion 6 first scenario: `Complete`), Longitude `5.3221`, no Altitude. Weather Alert runs: `Weather Alert`, `Get`, `Alert ID or URL` the id; Output keeps its default.
- Several input items: `getNodeParameter(name, i)` gives item i its own Latitude (and Longitude and Altitude in criterion 6, where an empty altitude leaves Altitude unset). Latitudes of a range are written with the decimals of the step, such as `60.03` or `60.003`.
- Output: the first output holds one item per input item, in input order. Data is read from `json.data` and compared with `toStrictEqual`. `json.source.fromStore` with `toBe(true)`.
- "the item fails with an input error whose message is": `execute` rejects with a `NodeOperationError` that is not a `NodeApiError`, whose `message` equals the text exactly (times written like `2026-12-03T12:30:00Z`, no fractions). "the item fails with the message": `execute` rejects and `message` equals the text.

## Requests, answers and the clock

- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request and is answered at once with `{ statusCode, statusMessage: '', headers, body }`, `body` a `Buffer`, lower-case headers. "Requests sent" count these calls, in the last run or, for "20 requests have been sent", in the whole scenario.
- Ordinary answer: status 200, `content-type: application/json`, `content-length`, `date` equal to the fake clock when the request is made and `expires` one minute later, the plain uncompressed bytes of `lf-compact-bergen.json`.
- "a body of N bytes": the same headers with an uncompressed body made from `lf-complete-bergen.json` by adding entries of `properties.timeseries` while the result stays at most N bytes, so it is between N - 1000 and N bytes.
- Recorded responses: status and headers of the `.meta.json`, the body gzip-compressed with `content-length` set. In criterion 6 the request with `lat=60.3913` gets Bergen and `lat=35.6762` Tokyo.
- Status answers (403, 429, 502, 503, 504): only `content-type` as given and `content-length`, the text as body. No `Date`, `Expires` or `Retry-After`.
- The clock is vitest's fake clock with `Date`, `setTimeout`, `clearTimeout`, `setInterval` and `clearInterval` faked. It is set to the scenario's time when a run starts. During a run, after two real event-loop turns without the run ending, it moves on by 20 ms whenever the node has a fake timer waiting, and otherwise waits 1 ms of real time without moving. So a run whose first request needs no timer and whose answer is handled without waiting receives that answer at exactly the scenario's time. A run must end within 120 s on that clock.
- A run that a step starts without giving an answer is carried out when a later step gives MET's answer, runs the node again or reads the result.
- Every step of the test runner must end within 3 s of real time. The run with 199 input items of criterion 5 is carried out within one step, so the node must handle an item, its request and its store update in well under 15 ms of real time, with the store at its limits. A store whose cost grows with the number of URLs ever seen will not make it.
