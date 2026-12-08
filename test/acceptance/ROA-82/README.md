# ROA-82 acceptance tests: a 200 whose body is only white space is unreadable and never stored

Files:

- `white-space.feature` with `white-space.steps.mts`: the scenario outlines of criteria 1 to 5, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `white-space.steps.mts`, so steps of the same text elsewhere do not run here.
- `before-change.test.mts`: criterion 6. Five unit tests, one for each scenario outline, each running all its rows and checking the same outcomes.
- `harness.mts`: the two described answers, the rows and a check on the node's request. It is not a test file.

The tests need no new file or exported name under `nodes/`. They run the node through `execute` and the trigger through `poll`, and never read static data.

## Shared harnesses

- The MET Norway Weather node runs through `runNode` of `test/acceptance/ROA-78/harness.mts`, exactly as `test/acceptance/ROA-78/README.md` says: Resource `Forecast`, Operation `Get`, Output by name, Fields `air_temperature` for Selected Fields, Latitude `60.3913`, Longitude `5.3221`, Altitude `12`, Detail `Compact`. One input item, the first request answered with the scenario's answer and any later one with 404 and an empty body, static data saved with `JSON.stringify` after each run, failed or not, and given to the next run as a fresh `JSON.parse`. Clock: vitest's fake `Date` in criterion 3.
- The MET Norway Weather Alert Trigger runs through `TriggerSession` of `test/acceptance/ROA-80/harness.mts`, exactly as `test/acceptance/ROA-80/README.md` says: polls with `getMode()` `'trigger'`, manual runs through the same `poll` with `getMode()` and `getActivationMode()` `'manual'`, static data through JSON after every run, the earlier poll at 21:19:31 with exactly one request and no error.
- Recorded answers: status and lower-case headers of the `.meta.json`, body gzip-compressed as recorded.

## The described answers

`a single space` and `a single line feed`: status 200, exactly the headers `content-type` `application/json;charset=UTF-8`, `last-modified` `Thu, 03 Dec 2026 21:34:00 GMT` and `content-length` `1`, and an uncompressed `Buffer` of one byte, 0x20 or 0x0A.

## What is read

- "exactly one request is sent": one call of the HTTP helpers in that run.
- "the unreadable answer": an instance of `NodeApiError` with `error.message` exactly `MET Norway sent a response that could not be read` and `error.failure.cause` `temporarily-unavailable`. For the node, `execute` throws it. For the trigger, `poll` throws it.
- Criterion 2: `execute` resolves with exactly one item over all outputs, `json` `toStrictEqual` `{ error: 'MET Norway sent a response that could not be read' }`, `pairedItem` `0`, `{ item: 0 }` or a list of exactly one `{ item: 0 }`.
- "with no If-Modified-Since header": exactly one request, and no header of that name in `options.headers` in any letter case, `undefined` values left out. "carries If-Modified-Since V": exactly one such header, the string V.
- "the node outputs 83 items": `execute` resolves with exactly 83 items over all outputs.
- "the trigger emits nothing": `poll` threw and gave no output. The 24 items: exactly 24, their `json.id` values the ids of `ma-current-nofilter-ims.json` not in `ma-current-nofilter.json`.
- "it returns 1 item with id ... and sample true": exactly one item over all outputs, `json.id` the text, `json.sample` the boolean `true`.
