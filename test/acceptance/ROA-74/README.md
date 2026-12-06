# ROA-74 acceptance tests: a body that cannot be decoded is unreadable

Files:

- `undecodable.feature` with `undecodable.steps.mts`: the scenarios of criteria 1 and 2, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `undecodable.steps.mts`, so steps of the same text elsewhere do not run here. The name of the scenario of criterion 2 is reworded to `The body of the first item cannot be decoded and the second item still runs`, only to keep the apostrophe of the issue's name out of a test name. Its steps are the issue's.
- `before-change.test.mts`: criterion 3. One unit test runs the three rows of scenario 1 through the node, the other the three rows of scenario 2, and they check the same outcomes as the scenarios.
- `harness.mts`: the fake execution context, the bodies and the checks, shared by both. It is not a test file.

The tests rely on no new file or exported name under `nodes/`. They run the node only.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). The context is the one of `test/acceptance/ROA-71/README.md`: one `{ json: {} }` per input item, real timers, fresh static data for each run, `continueOnFail()` as the scenario says.
- Parameters per input item, by display name: `Resource` `Weather Alert`, `Operation` `Get Many`, `Output` `Simplified` (options by name), then `Language` `en` and, for the marine item, `Geographic Domain` `marine` (options by value). Unset parameters give their `default`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, answered by its position: `{ statusCode, statusMessage: '', headers, body }`, lower-case headers, `body` a `Buffer`.

## Answers

- Described answer: status 200, only the headers `content-type: application/json` and `content-encoding: gzip` or `deflate`, no `content-length`, and the body of the row:
  - corrupt gzip: `1f 8b 08 00 00 00 00 00 00 03` then 64 bytes `ff` (74 bytes).
  - gzip cut off: the first 500 bytes of `gzipSync` (Node defaults) of `test/fixtures/metalerts/ma-current-en-marine.json`, whose whole is 5013 bytes.
  - corrupt deflate: `78 9c` then 64 bytes `ff` (66 bytes). It fails as zlib and as raw deflate.
- `ma-current-en.json`: the status and headers of its `.meta.json`, body gzip-compressed, `content-length` its compressed size.

## What is read

- "exactly one request is sent": one call of the HTTP helpers. "exactly two requests are sent, one for each input item": two calls, the first for `https://api.met.no/weatherapi/metalerts/2.0/current.json` with exactly `lang=en` and `geographicDomain=marine`, the second for the same path with exactly `lang=en`, query in any order. The URL is built from `url`, `baseURL` and `qs`.
- "the node stops with the unreadable answer": `execute` throws an instance of `NodeApiError` with `error.failure.cause === 'temporarily-unavailable'` and `error.message` exactly `MET Norway sent a response that could not be read`.
- Under Continue On Fail, `execute` must not throw. Items are counted over all outputs, in order. The first item's `json` is `toStrictEqual` `{ error: 'MET Norway sent a response that could not be read' }`. "paired with input item n": `pairedItem` is `n`, `{ item: n }` or a list of exactly one `{ item: n }`.
- "the simplified items of ma-current-en.json": the items the node gives for Language `en` alone, with Continue On Fail off and that answer, which must be 37 items without `error`. The remaining items must be exactly those, in order, `json` `toStrictEqual` with `source.fetchedAt` left out, each paired with input item 1.
