# ROA-87 acceptance tests: a 204 leaves the stored answer of the MET Norway Weather node as it was

Files:

- `store.feature` with `store.steps.mts`: the two scenarios of criteria 1 and 2, as the issue gives them, each with a comment naming its criterion. Every step is defined in `store.steps.mts`.
- `scenarios.test.mts`: criterion 3. Two unit tests, one for each scenario, checking the same outcomes.
- `harness.mts`: the node session, the answers and the checks, shared by both. It is not a test file.

The tests need no new file or exported name under `nodes/`, and they never read the static data. Before the change every test fails at the same step: the request after the 204 (22:25:00 for Forecast, 21:51:53 for Weather Alert) carries no `If-Modified-Since`.

## How the node is run

- The node and the credential are found with `test/acceptance/ROA-11/package-loader.mts`. The node is named `MET Norway Weather`, `continueOnFail()` is `false`, `getMode()` is `'manual'`, and each run has one input item `{ json: {} }`.
- Its `'node'` static data is saved with `JSON.stringify` after every run, failed or not, and given back as a fresh `JSON.parse` at the next. Nothing may be kept outside static data between runs.
- Parameters are set by display name, unset ones give their `default`. Forecast: `Resource` `Forecast`, `Operation` `Get`, `Detail` `Compact`, `Latitude` `60.3913`, `Longitude` `5.3221`, `Altitude` `12`, `Output` `Simplified`. Weather Alert: `Resource` `Weather Alert`, `Operation` `Get Many`, `Language` the option whose value is `no`, `Output` `Simplified`.
- Every request must be for `https://api.met.no/weatherapi/locationforecast/2.0/compact` with exactly the query `lat=60.3913`, `lon=5.3221`, `altitude=12`, or for `https://api.met.no/weatherapi/metalerts/2.0/current.json` with exactly `lang=no` (from `url`, `baseURL` and `qs`, in any order).

## Time

During a run, `Date`, `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval` and `performance` are vitest fakes starting at the clock of the step, and the clock jumps to any pending timer. Between runs the timers are real.

## Answers

Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, answered at once with `{ statusCode, statusMessage: '', headers, body }`, `body` a `Buffer`, header names lower case.

- A recorded response: the status and headers of its `.meta.json`, the body gzip-compressed, `content-encoding: gzip`, `content-length` the compressed length.
- The 204: status 204, only `content-length: 0`, an empty body.
- The 304: status 304, `date` the clock, `expires` 30 minutes later (both `toUTCString()`), `content-length: 0`, an empty body.

## What is read

- "exactly one request is sent": one call of the HTTP helpers in that run. "with If-Modified-Since V": in addition, that request's `options.headers` hold exactly one header of that name, in any letter case, ignoring keys whose value is `undefined`, equal to V.
- "the run raises nothing": `execute` resolved.
- "it gives N items" and "it gives no items": `execute` resolved, and all its outputs together hold N items (0 for no items).
- "each with source.fromStore true and source.lastModified V": every item's `json.source.fromStore` is the boolean `true` and `json.source.lastModified` is the string V.
