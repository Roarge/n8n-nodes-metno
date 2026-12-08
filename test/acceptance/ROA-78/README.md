# ROA-78 acceptance tests: a body that is not JSON is unreadable, whatever its content type

Files:

- `not-json.feature` with `not-json.steps.mts`: the scenarios of criteria 1 to 4, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `not-json.steps.mts`, so steps of the same text in other directories do not run here.
- `before-change.test.mts`: criterion 5. One unit test for each of the four scenarios runs all its rows through the node and checks the same outcomes.
- `harness.mts`: the fake execution context, the table of settings, the answers and the checks, shared by both. It is not a test file.

The tests rely on no new file or exported name under `nodes/`. They run the node only.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). One input item `{ json: {} }`, real timers, `continueOnFail()` `true` only in criterion 3. The node is named `MET Norway Weather`.
- Parameters by display name, among those shown for the values set so far, at the top level or in a shown collection, exactly one match, in this order: `Resource`, `Operation`, `Output`, then `Fields` when Output is `Selected Fields` (`air_temperature` for Forecast, `area` for Weather Alert; a `string` parameter gets the text, a `multiOptions` one a list of the one value), then the settings of the issue's table in the order written. Resource, Operation and Output choose an option by name. Another options parameter is chosen by value, or else by name ignoring case (`Detail` `Compact`, `Language` `en`, `Geographic Domain` `marine`, `Location Type` `Coordinates`, `Forecast Type` `Land Overview`). A `string` parameter gets the text as written (`'60.3913'`, `'2026-12-04'`, `'+01:00'`), a `number` parameter its number. Unset parameters give their `default`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request. The first is answered with the scenario's answer, any later one with 404 and an empty body. The answer is `{ statusCode, statusMessage: '', headers, body }`, lower-case headers, `body` a `Buffer`.
- Static data: `getWorkflowStaticData('node')` starts as `{}` in every scenario. In criterion 4 it is saved with `JSON.stringify` after the first run, which failed, and given back as a fresh `JSON.parse` to the second run, a new execution. Nothing may be kept outside static data between runs.
- Clock: in criterion 4 only, vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`) at 2026-12-07T12:00:00Z for the first run and 2026-12-07T12:01:00Z for the second. The second run starts when the step `MET answers that request with ...` gives its answer; the node receives that answer only if it sends a request.

## Answers

- A body that is not JSON: status 200, only `content-type` as the scenario gives it and `content-length`, the body as plain UTF-8 bytes, uncompressed.
- A recording: the status and headers of its `.meta.json`, body gzip-compressed (`content-encoding: gzip` as recorded), `content-length` its compressed size.

## What is read

- "exactly one request is sent": one call of the HTTP helpers in that run (the second run in criterion 4).
- "the unreadable answer" with Continue On Fail off: `execute` throws an instance of `NodeApiError` with `error.failure.cause === 'temporarily-unavailable'` and `error.message` exactly `MET Norway sent a response that could not be read`. The first run of criterion 4 must give it too.
- Criterion 3: `execute` resolves with exactly one item over all outputs, `json` `toStrictEqual` `{ error: 'MET Norway sent a response that could not be read' }`, and `pairedItem` `0`, `{ item: 0 }` or a list of exactly one `{ item: 0 }`.
- "the node outputs N items": `execute` resolves and gives exactly N items over all outputs.
