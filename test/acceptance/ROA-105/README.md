# ROA-105 acceptance tests: every operation refuses a coordinate number in exponent form

Files:

- `coordinates.feature` with `coordinates.steps.mts`: the scenarios of criteria 1, 2 and 3, as the issue gives them. Every step is defined in `coordinates.steps.mts`.
- `before-change.test.mts`: criterion 4. One unit test runs every row of criterion 1, and one runs the scenario of criterion 3, through the node with the same checks as the scenarios.
- `harness.mts`: the fake contexts, the rows and the checks. It is not a test file. It reuses `test/acceptance/ROA-11/package-loader.mts`, `loadAlertTrigger` of `test/acceptance/ROA-33/trigger-loader.mts`, and `recordedAnswer`, `requestUrl`, `expectRecordedRequest`, `inputError`, `outputItems`, `pairedIndex`, `recordedEntries` and `expectSimplified` of `test/acceptance/ROA-71/harness.mts`.

The tests rely on no new file or exported name under `nodes/`. They run the node and the trigger only. They do fix the message: exactly `<Latitude|Longitude> must be a finite number written with a dot as the decimal separator, such as 59.9139`, the message Get Many gives now.

## How the node is run

- As in `test/acceptance/ROA-102/README.md`: the node and the credential found as in ROA-11, one `{ json: {} }` per input item, real timers, fresh static data for each run, `continueOnFail()` as the scenario says, node named `MET Norway Weather`. Parameters are set per input item by display name, among those shown for the values set so far, with exactly one match: `Resource`, `Operation` and `Output` `Simplified` first, then the item's settings in the order written. Resource, Operation and Output choose an option by name. Another options parameter is chosen by value, or else by name ignoring case. A string parameter gets the text as written, such as `'60.3913'`, `'12'`, `'2026-12-04'` or `'+01:00'`.
- "given by an expression as the number x": `getNodeParameter(name, itemIndex, fallback?)` returns the JavaScript number `Number('x')`, such as `5.55e-17`, `1e-7` or `1e21`, for that parameter of that item, whatever the parameter's type.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request. Every request gets the recording `{ statusCode, statusMessage: '', headers, body }`, with the recorded status, lower-case headers and a gzip-compressed `Buffer` body.

## How the trigger is polled

- Found with `loadAlertTrigger` of ROA-33. Parameters are set as above, without Resource, Operation or Output: Language `en` by value, then Latitude as the number and Longitude `'5.3221'`. The rest stay at their `default`.
- `poll` is called once with `getNodeParameter(name, fallback?)` (no item index), `getNode()`, `getCredentials`, `getWorkflowStaticData(type)` giving empty objects, `getMode()` `'trigger'`, `getActivationMode()` `'activate'`, `getTimezone()` `'UTC'`, a no-op `logger` and the same two HTTP helpers. Timers and the clock are real.

## What is read

- "No request is sent": no call of either helper.
- "Stops with" or "raises an input error whose message is m": `execute` or `poll` throws an instance of `NodeOperationError` that is not a `NodeApiError`, and its `message` is exactly m.
- Criterion 3, "exactly one request is sent, for the second input item": one call, whose path and query equal `https://api.met.no/weatherapi` plus the `request.path` of the `.meta.json` of `lf-compact-bergen.json`, names and values percent-decoded, query in any order.
- "The first output item is exactly {...}": its `json` is `toStrictEqual` `{ error: m }`, and `pairedItem` is `0`, `{ item: 0 }` or a list of exactly one `{ item: 0 }`.
- "The simplified items of lf-compact-bergen.json": the items of a separate run of the second input alone, Continue On Fail off. That run must send the recorded request, must not throw and must give 83 items, none with an `error` key. The output items after the first must equal them in order, `json` `toStrictEqual` with `source.fetchedAt` left out, each paired with input item 1. Items are counted over all outputs of `execute`, in order.
- Criterion 4 also names the acceptance tests of ROA-9 (at `tests/ROA-9/v2`), ROA-15, ROA-33, ROA-71 and ROA-102. They are their own files and run unchanged. `test/coordinates.test.mts` "sends a number in exponent notation in plain decimal form" expects the old reading and is to be updated with the code, as the issue says.
