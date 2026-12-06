# ROA-73 acceptance tests: an error raised while reading a parameter keeps its description

Files:

- `expression-error.feature` with `expression-error.steps.mts`: the scenarios of criteria 1 and 2, as the issue gives them. Every step is defined in `expression-error.steps.mts`.
- `node-run.test.mts`: criterion 3. One unit test runs scenario 1 through the node and fails before the change. A second runs scenario 2 and passes before and after it.
- `harness.mts`: the fake execution context, shared by both. It is not a test file. It reuses the loader of `test/acceptance/ROA-11/` and the answer, request and item helpers of `test/acceptance/ROA-71/harness.mts`.

## How the node is run

- As in `test/acceptance/ROA-71/README.md`: the node and credential found as in ROA-11, one `{ json: {} }` per input item, real timers, fresh static data for each run, `continueOnFail()` as the scenario says, answers served by position through `helpers.httpRequest` or `helpers.httpRequestWithAuthentication`, gzip-compressed with the recorded status and headers.
- Each input item gets `Resource` `Forecast`, `Operation` `Get`, `Output` `Simplified` and `Detail` `Compact`, then its own settings. The second item of scenario 2 gets Latitude `'60.3913'`, Longitude `'5.3221'` and Altitude `'12'` as text. Longitude of the first item is not set and keeps its `default`.
- "reading Latitude throws the expression error": `getNodeParameter(name, itemIndex, ...)` throws one fixed object whenever `name` (or the part before the first `.`) is the `name` of the shown top-level parameter with display name `Latitude`, for that input item. The object is `new ExpressionError('invalid syntax', { description: 'The expression for Latitude could not be resolved', parameter: 'latitude' })`, from `n8n-workflow`. The node must read Latitude through `getNodeParameter` for each item.

## What is checked

- Criterion 1: no request is sent, and `execute` rejects with the very object `getNodeParameter` threw (`===`), still an `ExpressionError` and not a `NodeOperationError`, with message `invalid syntax`, `description` as above and `context.parameter` `latitude`. Wrapping, copying or changing it fails.
- Criterion 2: one request, the recorded request of `lf-compact-bergen.json` (path and query in any order). The first output item's `json` `toStrictEqual` `{ error: 'invalid syntax' }`, paired with input item 0 (`pairedItem` `0`, `{ item: 0 }` or `[{ item: 0 }]`). The remaining items equal, in order and with `source.fetchedAt` left out, what the node gives for the second item alone with Continue On Fail off, one per time step of the recording, each paired with input item 1.
- Output items are counted over all outputs of `execute`, in order.
