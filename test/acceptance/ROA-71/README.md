# ROA-71 acceptance tests: values refused before a request follow Continue On Fail

Files:

- `refused.feature` with `refused.steps.mts`: the scenarios of criteria 1 to 4, in that order, as the issue gives them. Criterion 2 is a Scenario Outline with the five rows of criterion 1: the issue's step "the node and the two input items of a row of scenario 1" is written out as the two steps of scenario 1 that set them.
- `before-change.test.mts`: criterion 5. One unit test runs the scenarios of criteria 1, 3 and 4 through the node again and checks the same outcomes. A second runs the rows of criterion 2 and passes before and after the change.
- `harness.mts`: the fake execution context, the answers and the rows of criterion 1, shared by both. It is not a test file.

Every step of `refused.feature` is defined in `refused.steps.mts`.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). The context is the one of `test/acceptance/ROA-68/README.md`: one `{ json: {} }` per input item, real timers, fresh static data for each run, and `continueOnFail()` as the scenario says (off where it says nothing).
- Parameters are set per input item, by display name, among the parameters shown for the values set so far, at the top level or in a shown collection, exactly one match: `Resource`, `Operation`, `Output` `Simplified`, then the item's settings in the order written. Resource, Operation and Output choose an option by name. Another options parameter is chosen by value, or else by name ignoring case (`Detail` `Compact`, `Language` `en`, `Geographic Domain` `marine`). A `string` parameter gets the text as written, such as `'4a'`, `'91'` or `'+01:00'`. A parameter "left empty" is not set and keeps its `default`.
- "set to an expression that resolves to null": `getNodeParameter(name, i, fallback?)` returns `null` for that parameter of that item. County, Event, Incident Name, Latitude and Longitude of Weather Alert Get Many must therefore treat `null` as left empty.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, answered by position: `{ statusCode, statusMessage: '', headers, body }`, with the recorded status and lower-case headers of the `.meta.json`, `body` a gzip-compressed `Buffer` and `content-length` its size.

## What is read

- A request's URL is built from `url`, `baseURL` and `qs`. "exactly one request is sent, for the second input item": one request, whose path and query equal those of `https://api.met.no/weatherapi` plus the `request.path` of the answer's `.meta.json`, each name and value percent-decoded, in any order. Criterion 3 checks the path `https://api.met.no/weatherapi/metalerts/2.0/current.json` and the query `lang=en` and `geographicDomain=marine` only.
- "the input error": `execute` throws an instance of `NodeOperationError` that is not a `NodeApiError`. "the message of the input error the node gives for the first item with Continue On Fail off": the message `execute` throws when it runs the first item alone, with Continue On Fail off and no request sent. The same message, exactly, is expected in the error item (criterion 1) and in the error that stops the node (criterion 2). "the same input error and message" (criterion 3): the same class and message as Language `en`, Latitude `60.3913` and Longitude left empty.
- Error item: `json` `toStrictEqual` `{ error: <message> }`. "paired with input item n": `pairedItem` is `n`, `{ item: n }` or a list of exactly one `{ item: n }`.
- "the simplified items of <answer>": the items the node gives for the good input alone, with Continue On Fail off and that answer. That run must send the recorded request, not fail and give no `error`. For the Weather Alert, Forecast and Nowcast answers it must give one item per feature or time step of the recording. The items are compared in order, `json` `toStrictEqual` with `source.fetchedAt` left out, and each must be paired with input item 1 (criterion 1) or 0 (criterion 3).
- Output items are counted over all outputs of `execute`, in order. In criterion 1 the error item comes first and the items of the second input follow it, with nothing else.
- Criterion 4: the `description` of the parameter with display name `County` shown for Weather Alert Get Many contains the last two sentences of the issue's text exactly.

## Version 2

`tests/ROA-71/v2` checks that the County description contains its sentences on the leading zero and on unknown codes, and no longer checks the first sentence word for word. The wording of its example moves to ROA-108.
