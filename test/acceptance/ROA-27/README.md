# ROA-27 acceptance tests: Weather Alert Get, one CAP file read by a purpose-written reader

Files:

- `cap.feature` with `cap.steps.mts`: the scenarios of criteria 1 to 9, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `cap.steps.mts`, so steps of the same text elsewhere do not run here. There are no unit tests.

The tests rely on no file or exported name under `nodes/` other than the node itself. They run the node only, and they do not read the store directly.

## What the tests fix that the issue leaves open

- The parameter that takes the id or URL is a top-level parameter with the display name exactly `Alert ID or URL` and `type: 'string'`. It must be the only parameter with that display name shown for Resource `Weather Alert` and Operation `Get`. Its `name`, description and placeholder are yours to choose. Record them in `docs/decisions/ROA-27.md`.
- Weather Alert has an Operation option named exactly `Get` (its `value` is yours). With Resource `Weather Alert` and that operation, exactly one parameter with the display name `Output` must be shown, with an option named `Simplified`.

## How the node is run

- The node and the credential are found as `test/acceptance/ROA-11/README.md` describes (`package-loader.mts`). One input item `{ json: {} }`, `continueOnFail()` `false`, a node named `MET Norway Weather`.
- Parameters, by display name among those shown for the values set so far: `Resource` `Weather Alert`, `Operation` `Get`, then `Output` `Simplified` only when the scenario names it (criteria 4 to 9), then `Alert ID or URL` with the text given. Options are chosen by `name`. Unset parameters give their `default`, so criteria 1 to 3 run with the default Output.
- Every call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request. Its URL is `url`, joined with `baseURL` when relative, then the values of `qs`. Its method is `method`, which must be absent or `GET`. It gets `{ statusCode, statusMessage: '', headers, body }` with lower-case headers and `body` a `Buffer`.
- `getWorkflowStaticData('node')` and `getWorkflowStaticData('global')` give objects that are saved with `JSON.stringify` after every run, failed or not, and given to the next run (a new execution) as a fresh `JSON.parse`. Each scenario starts with both empty. Nothing may be kept outside static data between runs.
- The clock is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`) in criteria 7 to 9, set before each run and unchanged during it. Timers are real. In criterion 9 the second run keeps the clock of the first, `2026-12-03T21:51:00Z`.

## Answers

- "the recorded response `ma-cap-first-alert.xml`": the status (200) and headers of `ma-cap-first-alert.meta.json`, including `content-type: application/xml;name="autoCAP-261203220000.0847_1_0.v3.cap.xml"`, `expires`, `last-modified` and `content-encoding: gzip`. The body is the file gzip-compressed, and `content-length` is its compressed size.
- Criteria 1, 2, 3 and 9, where the scenario gives no answer, answer every request with that same recorded response. In criterion 9 its content is not checked.
- Criteria 5 and 6: status 200, only `content-type: application/xml` and `content-length`, and the doc string as plain UTF-8 bytes, uncompressed. The doc string starts with `<?xml` and its lines keep the indentation shown inside it.

## What is read

- "it sends one GET request to U" and "the query holds exactly cap=X": exactly one request in the run. The URL before `?` equals U. The query, split on `&` and each name and value URI-decoded, is exactly the one pair `cap=X`.
- "no request is sent": neither helper was called.
- "the item fails with an input error": `execute` throws a `NodeOperationError` that is not a `NodeApiError`. Its message is not checked.
- Output: the items of all outputs, in order. An error thrown by `execute` fails every output step. "it outputs 1 item" and every step that reads "the item" require exactly one item. Values are compared with `toBe` for texts and `toStrictEqual` for `areaDesc` and `info`.
- Criterion 4: `Object.keys(json)` is exactly `identifier`, `sent`, `status`, `msgType`, `info`, `xml`, `source` in any order. `source` is present but its content is not checked. Each `info` entry has exactly the eight keys named, in any order. `xml` is a string equal to the recorded file decoded as UTF-8, and its UTF-8 bytes are the recorded bytes.
- Criterion 5: "that entry has no field named onset or headline" means the keys are absent, not `undefined` or `null`.
- Criterion 6: "the info entry" requires `info` to hold exactly one entry. `areaDesc` is `['Frøya <coast> "north" \'x\' Hitra ø']`.
- Criteria 7 and 8: the first run, at `2026-12-03T21:51:00Z` with the alert given as the id, must resolve and send exactly one request. In criterion 7 the second run's `info` is `toStrictEqual` the two entries of the table of scenario 4.
