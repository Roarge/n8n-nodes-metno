# ROA-106 acceptance tests: a parameter whose expression resolves to null counts as left empty

Files:

- `null.feature` with `null.steps.mts`: the scenarios of criteria 1, 2 and 3, as the issue gives them. Every step is defined in `null.steps.mts`.
- `before-change.test.mts`: criterion 4. One unit test for each scenario. Each runs every row of its scenario through the node with the same checks as the scenario.
- `harness.mts`: the rows, the answers and the checks. It is not a test file. It runs the node with `runNode` of `test/acceptance/ROA-71/harness.mts` and reuses that file's `parseInput`, `inputError`, `outputItems`, `pairedIndex`, `comparable` and `splitUrl`.

The tests rely on no new file or exported name under `nodes/` or `credentials/`. They run the node only. They do not fix any message: a null parameter must give the same error class and message as the same parameter left empty.

## How the node is run

- As `test/acceptance/ROA-71/README.md` says: the node and the credential found as in ROA-11, one `{ json: {} }` per input item, real timers, fresh static data for each run, `continueOnFail()` as the scenario says. Parameters are set per input item by display name, among those shown for the values set so far, exactly one match: `Resource`, `Operation`, `Output` `Simplified`, then the item's settings. `Location Type` `Coordinates` or `Station` and `Area Class` `Basic Statistical Unit` are options, chosen by value or else by name ignoring case. `Latitude` and `Longitude` get the text `'60.3913'` and `'5.3221'`, and `Harbour` `"oslo"` gets `'oslo'`.
- "set to an expression that resolves to null": `getNodeParameter(name, itemIndex, fallback?)` returns `null` for that parameter of that item (`language`, `variable`, `alert`, `harbour` or `station`), whatever fallback the node passes. The null parameter is set after the row's other settings, so Station is shown once Location Type is Station. "Left empty": the parameter is not set, and `getNodeParameter` returns its `default`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request. "MET answers with" a file: the first request gets the recording. "MET answers any request with" and "MET answers each request with" a file: each of the first five requests gets it. A recording is `{ statusCode, statusMessage: '', headers, body }`, with the recorded status and lower-case headers of the `.meta.json` beside the file (`.json`, `.xml` or `.txt` replaced by `.meta.json`), `body` a `Buffer`, gzip-compressed where the recorded `content-encoding` is `gzip`, and `content-length` its size.

## What is read

- A request's URL is built from `url`, `baseURL` and `qs` as ROA-71 builds it. Path and query are compared with each name and value percent-decoded, the query in any order.
- Criterion 1: exactly one request. Its path is `https://api.met.no/weatherapi` plus the path of the row, and its query is exactly the pairs of the row (`lang=en`, or `lat=60.3913`, `lon=5.3221` and `areaclass=grunnkrets`). `execute` must not throw. Its items, `json` `toStrictEqual` with `source.fetchedAt` left out, in order, must equal those of a separate run of the same item with the parameter left empty and the same answer. That run must send the recorded request, must not throw, must give at least one item and no item with an `error` key, and must give one item per feature for `ma-example-en.json` (5).
- Criterion 2: no request at all, and `execute` throws a `NodeOperationError` that is not a `NodeApiError`. A separate run of the same item with the parameter left empty (and Location Type Station for the Station row), with the same answers standing ready, must send no request and throw such an error too. The two must have the same constructor and the same message.
- Criterion 3: exactly one request, the recorded request of `tw-harbor-oslo.txt` (`/tidalwater/1.1/?harbor=oslo`). The first output item's `json` is `toStrictEqual` `{ error: m }`, where `m` is the message of the input error of a separate run of the first item alone with Continue On Fail off, which must send no request. It is paired with input item 0: `pairedItem` is `0`, `{ item: 0 }` or a list of exactly one `{ item: 0 }`. The other output items equal, as in criterion 1, the items of a separate run of Harbour `oslo` alone, each paired with input item 1. Items are counted over all outputs of `execute`, in order.
- Criterion 4 also names the acceptance tests of ROA-27, ROA-29, ROA-30, ROA-34, ROA-71, ROA-94 and ROA-102. They are their own files and run unchanged.

## A note on the feature text

Gherkin trims table cells, so `null<settings>` reads `null, Location Type "Coordinates", ...` in criterion 1 and `nulland Location Type "Station"` in the Station row of criterion 2, as does `left empty<settings>`. The steps take what follows `null` or `left empty` as the row's settings, with a leading `,` or `and` dropped.
