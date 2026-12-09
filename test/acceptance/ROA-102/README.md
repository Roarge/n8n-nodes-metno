# ROA-102 acceptance tests: Detail, Area Class and Language outside their options reach MET

Files:

- `refused.feature` with `refused.steps.mts`: the scenarios of criteria 1 to 4, as the issue gives them. Every step is defined in `refused.steps.mts`.
- `before-change.test.mts`: criterion 5. One unit test for each of criteria 1, 2 and 3, and one for criterion 4. Each runs every row of its scenario through the node with the same checks as the scenario.
- `harness.mts`: the fake execution context, the rows and the checks. It is not a test file. It reuses `test/acceptance/ROA-11/package-loader.mts` and `recordedAnswer`, `requestUrl`, `expectRecordedRequest`, `inputError`, `outputItems`, `pairedIndex`, `recordedEntries` and `expectSimplified` of `test/acceptance/ROA-71/harness.mts`.

The tests rely on no new file or exported name under `nodes/`. They run the node only, and they do not fix the message of the input error.

## How the node is run

- As in `test/acceptance/ROA-71/README.md`: the node and the credential found as in ROA-11, one `{ json: {} }` per input item, real timers, fresh static data for each run, `continueOnFail()` as the scenario says, node named `MET Norway Weather`. Parameters are set per input item by display name, among those shown for the values set so far, exactly one match: `Resource`, `Operation`, `Output` `Simplified`, then the item's settings in the order written. Resource, Operation and Output choose an option by name. Another options parameter is chosen by value, or else by name ignoring case (`Location Type` `Coordinates` gives `coordinates`, `Detail` `Compact` gives `compact`, `Area Class` `Basic Statistical Unit` gives `grunnkrets`, `Language` `en`, `Geographic Domain` `marine`). A string parameter gets the text as written, such as `'60.3913'` or `'12'`.
- "given by an expression as" a text: `getNodeParameter(name, itemIndex, fallback?)` returns that text, a string, as it is, for that parameter of that item (`detail`, `areaClass` or `language`, whatever name the shown parameter has). It is not matched against the options.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request. "MET answers any request with" and "MET answers each request with" a file: every request gets that recording, `{ statusCode, statusMessage: '', headers, body }`, with the recorded status and lower-case headers of the `.meta.json`, `body` a gzip-compressed `Buffer` and `content-length` its size.

## What is read

- A request's URL is built from `url`, `baseURL` and `qs` as ROA-71 reads it. "No request is sent": no call at all.
- "The node stops with an input error": `execute` throws an instance of `NodeOperationError` that is not a `NodeApiError`. Its message is not checked.
- Criterion 4, "exactly one request is sent, for the second input item": one call, whose path and query equal `https://api.met.no/weatherapi` plus the `request.path` of the answer's `.meta.json`, each name and value percent-decoded, query in any order.
- "The message of the input error the node gives for the first input item alone with Continue On Fail off": a separate run of that item alone, Continue On Fail off, the same answer. It must send no request and throw the input error above. The first output item's `json` must be `toStrictEqual` `{ error: <that message> }`, paired with input item 0: `pairedItem` is `0`, `{ item: 0 }` or a list of exactly one `{ item: 0 }`.
- "The simplified items of <answer>": the items of a separate run of the good input alone, Continue On Fail off, that answer. That run must send the recorded request, must not throw and must give no item with an `error` key; for the Forecast and Weather Alert recordings one item per time step or feature (83 and 29). The output items after the first must equal them in order, `json` `toStrictEqual` with `source.fetchedAt` left out, each paired with input item 1. Items are counted over all outputs of `execute`, in order.
- Criterion 5 also names the acceptance tests of ROA-11, ROA-14, ROA-30 and ROA-71. They are their own files and run unchanged.
