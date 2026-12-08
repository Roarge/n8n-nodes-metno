# ROA-27 acceptance tests: Weather Alert Get, one CAP file with a purpose-written reader

Files:

- `cap.feature` with `cap.steps.mts`: the scenarios of criteria 1 to 14, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `cap.steps.mts`. There are no unit tests.

## What the tests fix that the issue leaves open

- The parameter that takes the alert id or CAP URL has the display name `Alert ID or URL`. It must be the only parameter with that display name shown for Resource `Weather Alert` and Operation `Get` (at the top level or inside a shown collection). It gets the text exactly as the scenario writes it, so a `string` parameter is expected. Its `name`, description and default are yours to choose.
- The Operation option of criterion 10 is found by its `name` `Get` among the options of the one `Operation` parameter shown for Resource `Weather Alert`. Its `value` must be `get` and its `action` `Get a weather alert by ID`.
- `Resource`, `Operation` and `Output` choose the option whose `name` is `Weather Alert`, `Get`, `Simplified` or `Raw`. Where a scenario names no Output (criteria 1 to 3), Output keeps its `default`.

## How the node is run

- The node and the credential are found with `test/acceptance/ROA-11/package-loader.mts`, as ROA-11 describes. One input item `{ json: {} }`, a usable credential, `getNode()` named `MET Norway Weather`. `continueOnFail()` is `true` only in criterion 12. `getNodeParameter(name, 0, fallback?)` gives the value set, else the `default` of the shown parameter, else `fallback`, else throws.
- Parameters are set in the order `Resource`, `Operation`, `Output` (when named), `Alert ID or URL`.
- `getWorkflowStaticData('node')` and `getWorkflowStaticData('global')` return objects that are saved with `JSON.stringify` after each run, failed or not, and given as a fresh `JSON.parse` to the next run. A "new execution" is such a next run. So the store must hold only JSON values and nothing may be kept outside static data between runs.
- The clock is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`) where a scenario sets it, and real otherwise. Timers and `performance` are always real. Criterion 9 runs at 2026-12-03T21:51:00Z, the time of the stored run.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request. Every request of a run gets the answer the scenario has given by then, as `{ statusCode, statusMessage: '', headers, body }` with lower-case headers and `body` a `Buffer`. Where a scenario gives no answer (criteria 1 to 3 and the run of criterion 9), it is the recorded CAP file below.
- The "When ... runs again in a new execution" and "runs in a new execution" steps run the node when the next step reads the result, so the answer of criterion 13's `MET answers that request` step is in place for that run.

## Answers

- The recorded CAP file (criteria 4, 7, 8, 9 and 13): the status and headers of `test/fixtures/metalerts/ma-cap-first-alert.meta.json`, including `content-type: application/xml;name="autoCAP-261203220000.0847_1_0.v3.cap.xml"`, the body of `ma-cap-first-alert.xml` gzip-compressed with `content-encoding: gzip` and `content-length` set to the compressed length.
- Described answers (criteria 5, 6, 11, 12, 13 and 14): status 200, only `content-type` as given and `content-length`, the body as plain UTF-8 bytes, uncompressed. The doc strings of criteria 5 and 6 are sent without the indentation of the feature file, starting with `<?xml`.

## What is read

- A request: method absent or `GET`. The URL is `url`, joined to `baseURL` when `url` is not absolute, with `qs` appended (keys and values with `encodeURIComponent`). The part before `?` must equal the URL in the step, and the query, split on `&`, must hold exactly the given parts as raw text, in any order.
- "the item fails with an input error": `execute` rejects with a `NodeOperationError` that is not a `NodeApiError`. Its message is not checked.
- "an API error" and "the unreadable answer": `execute` rejects with a `NodeApiError` whose `failure.cause` is `temporarily-unavailable` and whose `message` is `MET Norway sent a response that could not be read`.
- Items: every output of `execute`, in order. Where items are read, `execute` must resolve. Values are compared with `toStrictEqual`.
- Criterion 4: `Object.keys(json)` is exactly the seven names, in any order, and the keys of each `info` entry exactly the eight names. `xml`, encoded as UTF-8, equals the bytes of `ma-cap-first-alert.xml`.
- Criterion 5: "no field named onset or headline" means the entry has no own property of that name. A property holding `undefined` fails.
- Criteria 7, 8 and 13: "as in scenario 4" means `json.info` equals the two entries of the criterion 4 table, with all eight fields each. The first run of criteria 7, 8 and 9 must send one request and resolve. The first run of criterion 13 must send one request and fail with the unreadable answer.
- Criterion 12: the only item's `json` equals `{ "error": "MET Norway sent a response that could not be read" }`, and `pairedItem` is `0`, `{ item: 0 }` or a list of exactly one `{ item: 0 }`.
- Criterion 14: the time from the call of `execute` to its end, measured with `performance.now()`, is under 1000 ms. The node module is loaded before the measurement starts.
