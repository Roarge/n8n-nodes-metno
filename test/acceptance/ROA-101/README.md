# ROA-101 acceptance tests: Continue On Fail covers network faults and Output or Fields errors

Files:

- `network-fault.feature` with `network-fault.steps.mts`: the scenarios of criteria 1 and 2.
- `expression-error.feature` with `expression-error.steps.mts`: the scenarios of criteria 3 and 4.
- `before-change.test.mts`: criterion 5. One unit test runs the four rows of scenario 1, one runs scenario 2, one scenario 3 and one scenario 4, with the same checks as the scenarios.
- `harness.mts`: the fake execution context, the replies and the checks. It is not a test file. It reuses `test/acceptance/ROA-11/package-loader.mts`, `requestUrl` and `expectRecordedRequest` of `test/acceptance/ROA-71/harness.mts`, and the pure helpers of `test/acceptance/ROA-97/harness.mts` (`settingsOf`, `recordedAnswer`, `outputItems`, `pairedIndex`, `comparable`, `expectSameItems`, `expectExactKeys`, `failureMessage`).

The tests rely on no new file or exported name under `nodes/`. They run the node only. They do not fix the message of a network failure, and they do not fix the message of the second item in criterion 2.

## How the node is run

- As in `test/acceptance/ROA-97/README.md`: the node and the credential found as in ROA-11, one `{ json: {} }` per input item, real timers, fresh static data for every run, `continueOnFail()` as the run says, node named `MET Norway Weather`. Parameters are set by display name in the same way: `Resource`, `Operation`, then the settings every item shares (`Output`, or `Detail` and `Output`), then the item's own settings (`Fields`, `Output` and so on). Unset parameters give their `default`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, answered by position. A recorded answer is served as in ROA-97 (status and headers of the `.meta.json`, body gzip-compressed, lower-case headers, `body` a `Buffer`). A request beyond the replies given gets 404 with an empty body.
- "Fails on the network": that call rejects with `Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })`, a new object for each call.
- "Throws the expression error when it is read": for that input item, `getNodeParameter(name, itemIndex, ...)` throws `new ExpressionError('invalid syntax', { description: 'The expression could not be resolved', parameter })` from `n8n-workflow` whenever `name`, or its part before the first `.`, is `parameter`, which is `output` or `fields`. A new object on each read. The other parameters of that item read normally. For Output, the value that decides which other parameters are shown stays its default.

## What is read

- `execute` must resolve in every run with Continue On Fail. Items are counted over all outputs, in order. "Paired with input item n": `pairedItem` is `n`, `{ item: n }` or a list of exactly one `{ item: n }`.
- "What the first input item alone gives with Continue On Fail off": a separate run, the same settings, only the first input item, its request failing on the network. When `execute` throws, it is exactly one item whose `json` is `{ error: <the thrown error's message> }`. Otherwise it is the items that run outputs. The output items paired with input item 0 must come first and be `toStrictEqual` to those, in order, with `source.fetchedAt` left out.
- "N output items follow": the items after those of input item 0 are exactly N, each paired with input item 1.
- "The simplified items of `<name>`": the items of a separate run of the second input item alone (in criterion 4 with Detail Compact), Output Simplified, Continue On Fail off, `<name>` as the only answer. That run must send one request, must not fail and must give no item with an `error` key; in criterion 1 it must give the row's count. Compared in order, `toStrictEqual`, `source.fetchedAt` left out.
- Criterion 2: the following item's `json` has exactly the one key `error`, whose value is a string.
- Criteria 3 and 4: "exactly one request is sent, for the second input item" means one call, whose URL is the recorded request of `lf-compact-bergen.json` (path and query in any order, as ROA-71 reads a request). The first output item's `json` is `toStrictEqual` `{ error: 'invalid syntax' }`, paired with input item 0. Criterion 3: each following item has exactly the keys `air_temperature` and `source`, in any order, `source` an object.
- The acceptance tests of ROA-73, ROA-97 and ROA-8 that criterion 5 names are their own files, run unchanged.
