# ROA-76 acceptance tests: Selected Fields items name only the derived fields they hold

Files:

- `derived.feature` with `derived.steps.mts`: the scenarios of criteria 1 and 2, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `derived.steps.mts`, so steps of the same text elsewhere do not run here.
- `before-change.test.mts`: criterion 3. One unit test runs the three rows of scenario 1 through the node, the other the three rows of scenario 2, and they check the same outcomes as the scenarios. The first fails before the change. The second passes before and after it, as the issue says.
- `harness.mts`: the fake execution context, the recorded answers, the rows and the checks, shared by both. It is not a test file.

The tests rely on no new file or exported name under `nodes/`. They run the node only.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). One input item `{ json: {} }`, real timers, fresh static data for each run, a usable credential, `continueOnFail()` false.
- Parameters are set by display name, among the parameters shown for the values set so far, at the top level or inside a shown collection, exactly one match, in this order: `Resource`, `Operation`, `Output` `Selected Fields` (each an option chosen by its name), then `Latitude`, `Longitude` and, for Sun and Moon, `Date` and `Offset`, each as the text `60.3913`, `5.3221`, `2026-12-04`, `+01:00` (Ocean: `60.4`, `4.5`; a `number` parameter gets the number), then `Fields`.
- `Fields` is set as in `test/acceptance/ROA-32/README.md`: a `string` parameter gets the names joined by a comma and a space (`event, timeUtc`), a `string` with `typeOptions.multipleValues` the list, a `multiOptions` the values of the matching options.
- `getNodeParameter(name, 0, fallback?)` reads the item's values. An unset parameter gives its `default`.
- The first call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` gets the recording: `{ statusCode, statusMessage: '', headers, body }` with the status and lower-case headers of the `.meta.json`, `body` the gzip-compressed `Buffer` of the `.json` file and `content-length` its size. Any later call gets 404 with an empty body. The request itself is not checked.

## What is read

- `execute` must not throw. Items are counted over all outputs, in order.
- "exactly the keys": `Object.keys(json)` equals the names given, in any order, and `source` is an object. The values the issue gives below each scenario are checked with `toBe` or `toStrictEqual`: the events and times of Sun and Moon in order, the first `timeUtc`, the first and last `sea_water_temperature`, and `snapped` `true` on every Ocean item where Fields keeps it.
- "the source of every item holds exactly": `Object.keys(json.source)` equals the names given, in any order, on every item. So no other key, such as `warning`, may appear for these 200 answers.
- "its derived is exactly [x] and its derivedNote is the note": on every item `source.derived` is `toStrictEqual` to `['x']` and `source.derivedNote` is the note, exactly.
