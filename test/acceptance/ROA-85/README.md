# ROA-85 acceptance tests: the store's limits drop bodies in the right order and measure older entries

Files:

- `limits.feature` with `limits.steps.mts`: the four scenarios of criteria 1 to 3, as the issue gives them, each with a comment naming its criterion. Every step is defined in `limits.steps.mts`.
- `scenarios.test.mts`: criterion 4. Four unit tests, one for each scenario, checking the same outcomes.
- `harness.mts`: the node session, the answers and the checks, shared by both. It is not a test file.

The tests need no new file or exported name under `nodes/`. Before the change every test fails at the step the issue's fault predicts: criterion 1 at 12:07 (the body of 60.01 is gone, so an input error), the first scenario of criterion 2 at 12:10 (the entry of 60.001 is gone, so a request), the second at 12:10 (the CAP entry is gone, so a request), criterion 3 at 12:04 (the body of 60.01 is still served).

## What the tests rely on

- As in `test/acceptance/ROA-28/README.md`: the node is found with `test/acceptance/ROA-11/package-loader.mts`, named `MET Norway Weather`, `continueOnFail()` `false`. Its `'node'` static data is saved with `JSON.stringify` after every run, failed or not, and given back as a fresh `JSON.parse`. Nothing may be kept outside static data between runs.
- Parameters are set by display name per input item, in the order `Resource`, `Operation`, `Detail`, `Latitude`, `Longitude`, `Altitude`, `Output`, `Alert ID or URL`. Forecast runs use `Forecast`, `Get`, `Compact`, Longitude `5.3221`, no Altitude, Output `Raw`. Latitudes are written with the decimals of the step, such as `60.003`. Weather Alert runs set only `Weather Alert`, `Get` and `Alert ID or URL`.
- "N bodies are stored" counts the entries that `storedEntries(staticData)`, the named export of `nodes/MetNorwayWeather/store.ts`, returns whose `body` is neither `undefined` nor `null`. Only criterion 1 reads it.
- Criterion 3 writes the static data `{ "responses": { <url>: <entry>, ... } }` in the order 60.02, 60.01, 60.03, each entry with exactly the keys the issue lists. `url` is `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=<lat>&lon=5.3221`. Every entry holds the same parsed body of about 300000 bytes. `fetchedAt` and `receivedAt` are the receipt time in milliseconds, `nextAllowedAt` 30 minutes later, the other times null.

## Time

During a run, `Date`, `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval` and `performance` are vitest fakes starting at the run's time, and the clock jumps to any pending timer, so the 200 ms spacing moves the clock on (a run of 199 items ends about 40 s after it starts). Between runs the timers are real. The scenario and the unit tests get 60 s of real time each (`vi.setConfig({ testTimeout })` in the step file, a timeout argument in the unit tests), and each step 60 s.

## Answers

Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, answered at once with `{ statusCode, statusMessage: '', headers, body }`, `body` a `Buffer`, header names lower case.

- Ordinary answer: status 200, `content-type: application/json`, `date` the fake clock at the request and `expires` 60 s later (both `toUTCString()`), `last-modified: Thu, 03 Dec 2026 10:50:00 GMT`, `content-length`, the plain bytes of `lf-compact-bergen.json`.
- "a body of N bytes": the ordinary answer with `lf-complete-bergen.json` in place of the body, its `properties.timeseries` extended by repeating its entries, written with `JSON.stringify`, within 1000 bytes of N.
- The 304: status 304, `date` the clock, `expires` 60 s later, `content-length: 0`, an empty body.
- "the recorded response X": status and headers of `X.meta.json`, the body gzip-compressed, `content-encoding: gzip`, `content-length` the compressed length. That run must send one request and resolve.

## What is read

- "no request is sent", "one request is sent": the number of requests in the last run. "N requests have been sent": in all runs of the scenario, and every run so far resolved with one item per input item.
- "with If-Modified-Since V": the one request's `options.headers` hold exactly one header of that name, in any letter case, ignoring keys whose value is `undefined`, equal to V.
- "the item's source.fromStore is true": `execute` resolved with one item in its first output, whose `json.source.fromStore` is `true`.
- "an input error whose message is M": `execute` rejected with a `NodeOperationError`, not a `NodeApiError`, whose `message` is exactly M.
