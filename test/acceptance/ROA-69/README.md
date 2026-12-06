# ROA-69 acceptance tests: the full source on Weather Alert and Nowcast items

Files:

- `source.feature` with `source.steps.mts`: the scenarios of criteria 1 to 8, one Scenario Outline each, in that order, with the issue's rows. Every step is defined in `source.steps.mts`, so steps of the same text elsewhere (such as `the node runs` of ROA-21) do not run here.
- `before-change.test.mts`: criterion 9. One unit test runs the settings and answers of criteria 1 to 8 through the node again and checks the same outcomes.
- `harness.mts`: the fake execution context and the answers, shared by both. It is not a test file.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). The context is the one of `test/acceptance/ROA-68/README.md`, with one input item `{ json: {} }` and `continueOnFail()` returning `false`.
- Parameters are set by display name, as in ROA-68. Weather Alert: `Resource` `Weather Alert`, `Operation` `Get Many`, `Language` `en`, `Geographic Domain` `marine`, then `Output`. Nowcast: `Resource` `Nowcast`, `Operation` `Get`, `Latitude` `60.3913`, `Longitude` `5.3221`, then `Output`. `Resource`, `Operation` and `Output` choose the option by its name (`Simplified` or `Raw`). Unset parameters give their `default`.
- The one call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` gets `{ statusCode, statusMessage: '', headers, body }`, with lower-case headers and `body` a `Buffer`.

## Answers

- "Its recording": the status and headers of the `.meta.json`, `content-length` set to the compressed size, the body gzip-compressed (`content-encoding: gzip`).
- Criterion 4: status 200, the single header `content-type: application/json`, the body of the recording uncompressed.

## The clock

In the scenarios with `the clock reads 2026-12-03T21:20:00Z when the response is received`, only `Date` is faked (`vi.useFakeTimers({ toFake: ['Date'] })`). It reads `2026-12-03T21:10:00Z` and stands still until the HTTP helper is called. The helper sets it to `2026-12-03T21:20:00Z` just before it returns, and it stays there until `execute` ends. So `fetchedAt` must be taken from `Date` after the answer has arrived. Timers are not faked.

## What is read

- Exactly one request must be sent: `https://api.met.no/weatherapi/metalerts/2.0/current.json` with exactly `lang=en` and `geographicDomain=marine`, or `https://api.met.no/weatherapi/nowcast/2.0/complete` with exactly `lat=60.3913` and `lon=5.3221`. Query pairs may come in any order.
- `execute` must not throw. Items are counted over all outputs, in order: exactly 29 (Weather Alert) or 23 (Nowcast) in Simplified output, and exactly 1 in Raw output.
- The source is `json.source` of every item, in both outputs, and must be a plain object.
- `fetchedAt`: a string matching `YYYY-MM-DDTHH:MM:SS` with optional fractions and then `Z`, denoting the instant given. `expires`, `lastModified` and `product` are compared as exact strings. "null" means the key is present with the value `null`. `fromStore` must be `false` itself.
- Criterion 8: the keys of `source`, in any order, are exactly `fetchedAt`, `revalidatedAt`, `expires`, `lastModified`, `fromStore`, `product`, `attribution` and `licenceUrl`, with no `warning`, `derived` or other key.
