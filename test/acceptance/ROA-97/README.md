# ROA-97 acceptance tests: Continue On Fail covers failures in reading an answer

Files:

- `continue-on-fail.feature` with `continue-on-fail.steps.mts`: the scenarios of criteria 1, 2 and 3, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `continue-on-fail.steps.mts`.
- `before-change.test.mts`: criterion 4. One unit test runs the nine rows of scenario 1 through the node, one runs scenario 2 and one runs scenario 3. They check the same outcomes as the scenarios.
- `harness.mts`: the fake execution context, the answers, the rows and the checks, shared by both. It is not a test file.

The tests rely on no new file or exported name under `nodes/`. They run the node only, and do not fix the message of either failure.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). One `{ json: {} }` per input item, real timers, fresh static data (`getWorkflowStaticData` starts as `{}`) for every run, `continueOnFail()` as the run says. The node is named `MET Norway Weather`.
- Parameters per input item, by display name, among those shown for the values set so far, at the top level or in a shown collection, exactly one match, in this order: `Resource`, `Operation`, `Output` (all three chosen by option name), `Fields` (`air_temperature`, as text) when Output is Selected Fields, `Location Type` `Coordinates` for Air Quality, then the settings of the item as written. Another options parameter is chosen by value, or else by name ignoring case. A `number` parameter gets its number, any other the text (`'59.9139'`, `'2026-12-05'`, `'+01:00'`, County `'46'`). Unset parameters give their `default`. `getNodeParameter(name, i, fallback?)` reads input item `i`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, answered by position with `{ statusCode, statusMessage: '', headers, body }`, lower-case headers, `body` a `Buffer`. A request beyond the answers given gets 404 with an empty body.

## Answers

- A recorded response `<name>`: the status and headers of its `.meta.json`, the body gzip-compressed as the recorded `content-encoding: gzip` says, `content-length` its compressed size.
- The described answer of criterion 3: status 200, only `content-type: application/json`, `content-encoding: br` and `content-length`, the bytes of `lf-compact-bergen.json` as stored, uncompressed.

## What is read

- `execute` must resolve in the run with Continue On Fail. Items are counted over all outputs, in order. "Paired with input item n": `pairedItem` is `n`, `{ item: n }` or a list of exactly one `{ item: n }`.
- "exactly 2 requests are sent": two calls of the HTTP helpers.
- "What the first input item alone gives with Continue On Fail off": a separate run, the same settings, only the first input item, the scenario's first answer. When `execute` throws, it is exactly one item whose `json` is `{ error: <the thrown error's message> }`. Otherwise it is the items that run outputs. The output items paired with input item 0 must come first and be `toStrictEqual` to those, in order, with `source.fetchedAt` left out.
- "N output items follow": the items after those of input item 0 are exactly N, each paired with input item 1.
- "the simplified items of `<good answer>`": the items of a separate run of the second input item alone, Output Simplified, Continue On Fail off, `<good answer>` as the only answer. That run must send one request, must not fail and must give the row's count of items, none with an `error` key. The following items are compared with them in order, `toStrictEqual`, `source.fetchedAt` left out.
- Criterion 2: each following item has exactly the keys `air_temperature` and `source`, in any order, and `source` is an object.
- Criterion 3: the following item's `json.data` is `toStrictEqual` to the parsed `lf-compact-bergen.json`.
- The acceptance tests of ROA-32, ROA-34 and ROA-74 that criterion 4 names are their own files, run unchanged.
