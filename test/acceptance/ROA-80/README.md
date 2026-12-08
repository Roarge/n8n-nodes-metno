# ROA-80 acceptance tests: the alert trigger refuses an HTML page, a redirect and a body that is not JSON

Files:

- `answers.feature` with `answers.steps.mts`: the scenario outlines of criteria 1 and 2, as the issue gives them, each with a comment naming its criterion. Every step is defined in `answers.steps.mts`, so steps of the same text elsewhere do not run here.
- `before-change.test.mts`: criterion 3. Six unit tests, one for each row of the two outlines, checking the same outcomes as the scenarios.
- `harness.mts`: the trigger session, the answers and the checks, shared by both. It is not a test file.

The tests need no new file or exported name under `nodes/`. They run the trigger only, through `poll`, and never read its static data.

## How the trigger is run

- Found, created and given parameters as `test/acceptance/ROA-33/README.md` says (`trigger-loader.mts`, parameters by display name). Language by value (`en`, `no`). Unset parameters give their `default`.
- A poll has `getMode()` `'trigger'` and `getActivationMode()` `'activate'`. A manual run calls the same `poll` with `getMode()` `'manual'` and `getActivationMode()` `'manual'`, as in ROA-34.
- `getWorkflowStaticData(type)` gives one object per type. It lasts for the whole scenario and goes through `JSON.stringify` and `JSON.parse` after every poll and manual run, failed or not. Nothing may be kept outside static data between runs.
- The clock is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`), standing still during a run. Timers are real.
- The earlier poll at 21:19:31 must send exactly one request and must not throw.

## Answers

- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request. It resolves to `{ statusCode, statusMessage: '', headers, body }`, lower-case headers, `body` a `Buffer`. The fake helper never follows a redirect, whatever the options. The answer given stays the answer to every later request until another is given.
- A recorded answer: status and lower-case headers of its `.meta.json`, body gzip-compressed (`content-encoding: gzip` as recorded).
- The described answers, uncompressed, with only these headers:
  - an HTML page: 200, `content-type` `text/html; charset=utf-8`, `last-modified` `Thu, 03 Dec 2026 21:34:00 GMT`, `content-length`, the body of the issue's table.
  - a redirect to the documentation: 302, `location` `https://api.met.no/weatherapi/metalerts/2.0/documentation`, `content-length` `0`, empty body.
  - a body that is not JSON: 200, `content-type` `text/plain;charset=UTF-8`, `last-modified` `Thu, 03 Dec 2026 21:34:00 GMT`, `content-length`, body `not json`.

## What is read

- "exactly one request is sent": one call of the HTTP helpers in that run.
- If-Modified-Since: from `options.headers`, names in any letter case, `undefined` values left out. "carries If-Modified-Since V": exactly one request with exactly one such header, the string V. "with no If-Modified-Since header": exactly one request with none.
- "raises an input error": `poll` throws an instance of `NodeOperationError` that is not a `NodeApiError`. "raises an API error": an instance of `NodeApiError`. In both, `error.message` equals the text exactly and `error.failure?.cause` equals the cause.
- "the trigger emits nothing" after the error: `poll` threw and gave no output.
- Emitted items are every item of every output `poll` resolves to, each `{ json }`. The 24 items: their `json.id` values, as a set, are the ids of `ma-current-nofilter-ims.json` that are not in `ma-current-nofilter.json`, and there are exactly 24 items.
- "it returns 1 item with id ...": exactly one item over all outputs, `json.id` the text, `json.sample` the boolean `true`, `json.source.fromStore` the boolean `false`.
