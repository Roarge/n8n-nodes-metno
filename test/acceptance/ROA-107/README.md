# ROA-107 acceptance tests: Geographic Domain and the Language of Get Examples and the trigger reach MET unchecked

Files:

- `refused.feature` with `refused.steps.mts`: the scenarios of criteria 1 to 5, as the issue gives them, each with a comment naming its criterion. Every step is defined in `refused.steps.mts`.
- `before-change.test.mts`: criterion 6. One unit test for each of criteria 1 to 5, running every row of its scenario with the same checks as the scenario.
- `harness.mts`: shared support, not a test file. It runs the node through `runNode` of `test/acceptance/ROA-102/harness.mts`, and the trigger through its own `runTrigger`.

The tests rely on no new file or exported name under `nodes/`. They run the node and the trigger only, and they do not fix the message of any input error.

## The node (criteria 1 to 3)

- Run exactly as `test/acceptance/ROA-102/README.md` says: Resource `Weather Alert`, Output `Simplified`, parameters by display name, `Language` and `Geographic Domain` chosen by value (`en`, `marine`). A parameter "given by an expression as" a text: `getNodeParameter(name, itemIndex, fallback?)` returns that text, as it is, for that item.
- "The node stops with an input error": `execute` throws a `NodeOperationError` that is not a `NodeApiError`. Criterion 3's checks are those of ROA-102 criterion 4; for `test/fixtures/metalerts/ma-example-en.json` the good input alone must give 5 items.

## The trigger (criteria 4 and 5)

- The trigger is found as in `test/acceptance/ROA-33/README.md`. Parameters by display name as in ROA-34 (`Language` by value). A parameter given by an expression: `getNodeParameter(name, fallback?)` returns the text, as it is. `Include Alerts Active at Start` is set off where the scenario says so; otherwise it keeps its default.
- One call of `poll` with empty static data (`getWorkflowStaticData(type)` gives `{}`), real timers and the real clock. A poll: `getMode()` `'trigger'`, `getActivationMode()` `'activate'`. A manual run: `getMode()` `'manual'`, `getActivationMode()` `'manual'`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request and resolves to the recording, as in ROA-34 (recorded status and lower-case headers, gzip body).
- "No request is sent": no such call. "Raises an input error": `poll` throws a `NodeOperationError` that is not a `NodeApiError`.

## Criterion 6

The acceptance tests of ROA-14, ROA-33, ROA-34, ROA-71, ROA-94 and ROA-102 are their own files and run unchanged.
