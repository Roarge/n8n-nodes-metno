# ROA-16 acceptance tests: alert awareness level and type as separate fields

Files:

- `awareness.feature` with `awareness.steps.mts`: the scenarios of criteria 1 to 5 as the issue gives them, in that order, each with a comment naming its criterion. There are no unit tests.

Every step of the feature is defined in `awareness.steps.mts`. It uses no step of ROA-11 or ROA-14, but runs the node the same way ROA-15 does. No file, export or signature under `nodes/` is fixed by these tests. They see only the node's output.

## How the node is found and run

- The node and the credential are found with `test/acceptance/ROA-11/package-loader.mts`, as ROA-11 describes.
- `When the node runs for one input item` calls `execute` once, with the fake execution context of ROA-14 and ROA-15: one input item `{ json: {} }`, `continueOnFail()` returns `false`, fresh workflow static data, and `getNodeParameter(name, 0, fallback?)` gives the value set, or else the `default` of the shown top-level parameter with that name, or else `fallback`, or else it throws.
- Parameters are set by `displayName` among those shown, in the order `Resource` (option named `Weather Alert`), `Operation` (`Get Many`), `Output` (`Simplified`), `Language` (value `en` or `no`), then `Geographic Domain` (`marine`, an option value, else an option name ignoring case, else the text). A parameter may sit inside a shown `collection`. All else keeps its default.
- Every request, through `helpers.httpRequest` or `helpers.httpRequestWithAuthentication`, gets the scenario's answer: `{ statusCode, statusMessage: '', headers, body }` with `body` a `Buffer`.
  - "the recorded response X (status 200)": status and lower-case headers of `X.meta.json`, the body gzip-compressed with `content-encoding: gzip`.
  - Criterion 4: status 200, `content-type: application/json`, `content-length`, and the plain uncompressed bytes of `ma-example-en.json`.

## What is read

- `execute` must resolve. Its outputs are read in order and flattened. Items are found by position (criterion 1, which also checks the first item's `id`) or by `json.id`, which must match exactly one item.
- `awarenessLevel` and `awarenessTypeId` must be JavaScript numbers. `awarenessColour`, `awarenessLevelName` and `awarenessTypeName` must be strings exactly as MET wrote them, case and hyphens kept. Values are compared with `toStrictEqual`, so `"2"` in place of `2` fails.
- Criterion 5: the number of items must equal the number of features (37). Each item must hold the five fields with a value that is not `null` or `undefined`. For each feature, the item with its id gives back `awareness_level` from `String(awarenessLevel) + "; " + awarenessColour + "; " + awarenessLevelName`, and `awareness_type` from `String(awarenessTypeId) + "; " + awarenessTypeName`.
- `awareness_level`, `awareness_type`, `source` and `pairedItem` are not checked here.
