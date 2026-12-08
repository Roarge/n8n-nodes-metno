# ROA-96 acceptance tests: a manual run of the alert trigger asks for the example in full once its stored body is gone

Files:

- `sample.feature` with `sample.steps.mts`: the scenario of criterion 1, as the issue gives it. Every step is defined in `sample.steps.mts`.
- `before-change.test.mts`: criterion 2. One unit test that runs the same scenario and checks the same outcomes.
- `harness.mts`: the trigger session, the answers and the checks, shared by both. It is not a test file.

The tests need no new file or exported name under `nodes/`. On the base branch both fail at the manual run of 15:40:00, which sends `If-Modified-Since` "Thu, 03 Dec 2026 21:50:52 GMT" for the example URL.

## How the trigger is run

- As `test/acceptance/ROA-93/README.md` says: found with `trigger-loader.mts` of ROA-33, parameters set by display name, Language by value (`en`), Include Alerts Active at Start off, the rest at their `default`. A poll calls `poll` with `getMode()` `'trigger'` and `getActivationMode()` `'activate'`, a manual run the same `poll` with `'manual'` and `'manual'`.
- `getWorkflowStaticData(type)` gives one object per type for the whole scenario and goes through `JSON.stringify` and `JSON.parse` after every run, failed or not. Nothing may be kept outside static data between runs.
- The clock is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`), standing still during a run. Timers are real.
- The 20 polls set the parameter `County` (display name) to the string `01`, `02`, ... `20` before each poll, and it stays `20` for the manual runs after them. Each poll must send exactly one request, throw nothing, and resolve to `null` or to outputs with no item.

## Answers

- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request and resolves to `{ statusCode, statusMessage: '', headers, body }`, lower-case headers, `body` a `Buffer`.
- A recorded answer has the status and lower-case headers of the `.meta.json` and a gzip-compressed body.
- The 304: status 304, only `date` (the clock, `toUTCString()`), `expires` (one minute later) and `content-length: 0`, an empty body. It answers a request whose `options.headers` hold an `If-Modified-Since` (any letter case, `undefined` values left out). Any other request gets `ma-example-en.json`.

## What is read

- Requests, items and `source.fromStore` as in ROA-93: `expectRequestCount`, `expectIfModifiedSince` and `expectSample` of `test/acceptance/ROA-93/harness.mts`. "returns 1 item" also requires that `poll` did not throw.
- The store: `storedEntries(data)`, the named export of `nodes/MetNorwayWeather/store.ts`, applied to every object `getWorkflowStaticData` gave out, all results together. A body is kept when the entry's `body` is neither `undefined` nor `null`. "N bodies are stored" counts those entries. "The store keeps the body of P" asks for an entry whose `url` is exactly `https://api.met.no/weatherapi` + P with a kept body, such as `https://api.met.no/weatherapi/metalerts/2.0/current.json?county=01&lang=en`. "Does not keep" asks that there is none.
