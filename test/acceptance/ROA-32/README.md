# ROA-32 acceptance tests: Output choices and Continue On Fail across every operation

Files:

- `output.feature` with `output.steps.mts`: the scenarios of criteria 1 to 8, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `output.steps.mts`.
- `harness.mts`: the fake execution context and the answers. It is not a test file.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). One `{ json: {} }` per input item, real timers, fresh static data for each run, a usable credential. `continueOnFail()` is `true` only in criterion 7.
- Parameters are set per input item, by display name, among the parameters shown for the values set so far, at the top level or inside a shown collection, exactly one match: `Resource`, `Operation`, `Output`, then the scenario's settings in the order written, then `Fields`. Resource, Operation and Output choose an option by its name. Another options parameter is chosen by value, or else by name ignoring case (`Detail` `Compact`, `Language` `en`, `Geographic Domain` `marine`, `Location Type` `Coordinates`). Other parameters get the text as written (a `number` parameter its number). A parameter not named, such as Offset in "no Offset" or in an empty table cell, keeps its `default`. Air Quality gets `Location Type` `Coordinates` first.
- `getNodeParameter(name, i, fallback?)` reads input item `i`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, answered by position with `{ statusCode, statusMessage: '', headers, body }`, lower-case headers, `body` a `Buffer`.

## The Fields parameter (a choice the issue leaves open)

With Output `Selected Fields`, exactly one parameter with display name `Fields` must be shown. Its form may be one of:

- `type: 'string'`: it gets the names joined by a comma and a space, such as `air_temperature, next_1_hours_precipitation_amount`. The node splits on commas and trims.
- `type: 'string'` with `typeOptions.multipleValues: true`: it gets the list of names.
- `type: 'multiOptions'`: it gets the values of the options whose value, or else name, is each name.

Where a scenario sets Selected Fields without naming Fields, Fields is `air_temperature` for Forecast, `area` for Weather Alert and `sea_water_temperature` for Ocean Forecast, as the issue says.

## Answers

- A recorded response `<name>`: the status and headers of `<name>.meta.json`, the body of its `body_file` (else `<name>.json`), gzip-compressed when the recorded `content-encoding` is `gzip`, with `content-length` set to the bytes sent.
- "status 204 with no body": status 204, no headers, an empty body.
- "status 200, Content-Type ..., Content-Length 0 and an empty body": only `content-type` and `content-length: 0`.
- "status N, Content-Type T, body B": only `content-type` and `content-length`, the body uncompressed.
- Criterion 4, forecast: the recorded headers of `lf-compact-bergen` and `JSON.stringify` of `lf-compact-bergen.json` with `properties.timeseries` set to `[]`, gzip-compressed.

## What is read

- Criterion 1: the shown `Output` parameter has `type: 'options'`, its option names are exactly `Simplified`, `Raw` and `Selected Fields` in any order, and its `default` is the value of the option named `Simplified`.
- Items are counted over all outputs of `execute`, in order. Where items are expected, `execute` must not throw.
- "exactly the keys": `Object.keys(json)` equals the names given, in any order, and `source` is an object. Values are compared with `toStrictEqual`, so null stays null.
- Raw: `json.data` is `toStrictEqual` to the parsed body, and in criterion 4 `json.source` is an object.
- "the item fails with an input error": with Continue On Fail off, `execute` throws a `NodeOperationError` that is not a `NodeApiError`, with `error.failure.cause` and `error.message` as given.
- "the execution does not fail": `execute` resolved and no item has an `error` key.
- "paired with input item n": `pairedItem` is `n`, `{ item: n }` or a list of exactly one `{ item: n }`.
- Criterion 7: the first item's `json` is `toStrictEqual` to `{ error: <message> }`. "The simplified items of X" are the items the node gives when it runs the second input alone, with Output Simplified, Continue On Fail off and X as the only answer: one request, no error items. The remaining items are compared in order with `toStrictEqual`, leaving out `source.fetchedAt`.
