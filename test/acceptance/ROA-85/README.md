# ROA-85 acceptance tests: the store's limits keep the bodies they should

Files:

- `limits.feature` with `limits.steps.mts`: the scenarios of criteria 1 to 3, as the issue gives them, each with a comment naming its criterion. Every step is defined in `limits.steps.mts`.
- `before-change.test.mts`: criterion 4. One unit test for each scenario, checking the same outcomes as the scenario.
- `harness.mts`: the node run, the answers and the checks, shared by both. It is not a test file.

All eight tests fail before the change and pass after it. No new file or exported name under `nodes/` is needed.

## What the tests rely on

- The store is read only through `storedEntries(staticData)`, the named export of `nodes/MetNorwayWeather/store.ts`, as `test/acceptance/ROA-25/README.md` and `test/acceptance/ROA-28/README.md` fix it. "N bodies are stored" counts the entries it returns whose `body` is neither `undefined` nor `null`.
- The node is found with `test/acceptance/ROA-11/package-loader.mts` and named `MET Norway Weather`. `continueOnFail()` is `false`. Its `'node'` static data is saved with `JSON.stringify` after every run, failed or not, and given back as a fresh `JSON.parse`. Nothing may be kept outside static data between runs.
- Parameters are set by display name, per input item, in the order `Resource`, `Operation`, `Detail`, `Latitude`, `Longitude`, `Altitude`, `Output`, `Alert ID or URL`. Forecast runs use `Forecast`, `Get`, `Compact`, Longitude `5.3221`, no Altitude, Output `Raw`. Weather Alert runs set only `Weather Alert`, `Get` and `Alert ID or URL`. Latitudes of "N input items, Latitude A to B in steps of S" are written with the decimals of S, such as `60.003`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request and is answered at once with `{ statusCode, statusMessage: '', headers, body }`, `body` a `Buffer`, header names lower case. Request headers are read from `options.headers`, names in any letter case, keys whose value is `undefined` ignored.

## Scenario 3's static data

The test writes `{ "responses": { ... } }` with three entries, keyed and with `url` `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=<lat>&lon=5.3221`, in the order 60.02, 60.01, 60.03. Each has exactly `url`, `body` (a body of 300000 bytes, parsed), `status` 200, `lastModified`, `expires`, `date` and `revalidatedAt` null, `fetchedAt` and `receivedAt` the receipt time in milliseconds, `nextAllowedAt` 30 minutes later. No `bodyBytes`, no `usedAt`.

## Time

During a run, `Date`, `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval` and `performance` are vitest fakes, starting at the time given. Whenever a fake timer is pending the clock jumps to it, so the 200 ms spacing of ROA-67 moves the clock on. Between runs the timers are real. Vitest stops a scenario after 5 s of real time. The run of 199 items with bodies of 600000 bytes takes about 2.7 s today, so the work per item must not grow.

## Answers

- Ordinary answer: status 200, `content-type: application/json`, `date` the fake clock at the request and `expires` 60 s later (both `toUTCString()`), `last-modified: Thu, 03 Dec 2026 10:50:00 GMT`, `content-length`, the plain bytes of `lf-compact-bergen.json`.
- "a body of N bytes": the headers of the ordinary answer with `lf-complete-bergen.json`, its `properties.timeseries` extended by repeating its entries, written with `JSON.stringify`, within 1000 bytes of N.
- "a 304": status 304, only `date` (the clock), `expires` (60 s later) and `content-length: 0`, an empty `Buffer`.
- "the recorded response X": status and headers of `X.meta.json`, the body file gzip-compressed, `content-encoding: gzip`, `content-length` the compressed length.

## What is read

- Setup runs (every run before a "requests have been sent" step, and the CAP run) must resolve with one output item per input item. The CAP run must send exactly one request.
- "N requests have been sent": in all runs of the scenario. "no request is sent" and "one request is sent": in the last run. "one request is sent, with If-Modified-Since V": exactly one request with exactly one such header, the string V.
- "source.fromStore is true": `execute` resolved with exactly one item whose `json.source.fromStore` is `true`.
- "an input error whose message is M": `execute` rejected with a `NodeOperationError` that is not a `NodeApiError`, `message` exactly M.
