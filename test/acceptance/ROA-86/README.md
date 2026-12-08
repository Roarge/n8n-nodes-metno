# ROA-86 acceptance tests: the alert trigger gives nothing for a 204 or an empty answer

Files:

- `answers.feature` with `answers.steps.mts`: the five scenarios of criteria 1 to 3, as the issue gives them, each with a comment naming its criterion. Every step is defined in `answers.steps.mts`.
- `scenarios.test.mts`: criterion 4. Five unit tests, one for each scenario, checking the same outcomes.
- `harness.mts`: the answers of the issue's table and the checks. It is not a test file. It runs the trigger through `TriggerSession` of `test/acceptance/ROA-80/harness.mts`.

The tests need no new file or exported name under `nodes/`. They run the trigger only, through `poll`, and never read its static data.

## How the trigger is run

As `test/acceptance/ROA-80/README.md` says: parameters by display name, Language by value, a poll with `getMode()` `'trigger'` and `getActivationMode()` `'activate'`, a manual run through the same `poll` with `'manual'` for both. Static data lasts for the whole scenario and goes through `JSON.stringify` and `JSON.parse` after every run, failed or not. The clock is vitest's fake `Date`, standing still during a run. Timers are real. The earlier poll at 21:19:31 must send exactly one request and must not throw.

## Answers

- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, resolving to `{ statusCode, statusMessage: '', headers, body }`, lower-case headers, `body` a `Buffer`.
- A recorded answer: status and lower-case headers of its `.meta.json`, body gzip-compressed (`content-encoding: gzip` as recorded).
- The described answers have an empty `Buffer` as body and only these headers:
  - a 204: status 204, `content-length` `0`.
  - a 204 with an HTML type: status 204, `content-type` `text/html; charset=utf-8`, `content-length` `0`.
  - an empty 200: status 200, `content-type` `application/json`, `content-length` `0`.

## What is read

- "exactly one request is sent": one call of the HTTP helpers in that run.
- If-Modified-Since: from `options.headers`, names in any letter case, `undefined` values left out. "carries If-Modified-Since V": exactly one request with exactly one such header, the string V. "with no If-Modified-Since header": exactly one request with none.
- "raises nothing": `poll` did not throw.
- "raises an input error": `poll` threw an instance of `NodeOperationError` that is not a `NodeApiError`, `error.message` equal to the text and `error.failure?.cause` equal to the cause.
- "the trigger emits nothing" and "it returns no item": `poll` threw and resolved to nothing, or resolved to `null`, or resolved to an array of arrays that together hold no item. `undefined` without a throw does not count.
- Emitted items are every item of every output `poll` resolves to. The 24 items: exactly 24, their `json.id` values as a set the ids of `ma-current-nofilter-ims.json` not in `ma-current-nofilter.json`.
- "it returns 1 item with id I and sample true": no throw, exactly one item over all outputs, `json.id` equal to I and `json.sample` the boolean `true`.
