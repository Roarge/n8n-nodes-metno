# ROA-104 acceptance tests: Selected Fields keeps the units of its chosen fields only

Files:

- `units.feature` with `units.steps.mts`: the scenarios of criteria 1, 2 and 3, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `units.steps.mts`.
- `before-change.test.mts`: criterion 4. Three unit tests run the scenario of criterion 1 and the Air Quality and Tide rows of criterion 2 through the node and check the same outcomes. Each fails before the change. The scenario of criterion 3 passes before and after it.
- `harness.mts`: the fake execution context, the recorded answers and the checks, shared by both. It is not a test file.

The tests rely on no new file or exported name under `nodes/`. They run the node only, so where the change is made is free.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). One input item `{ json: {} }`, real timers, fresh static data for each run, a usable credential, `continueOnFail()` false.
- Parameters are set by display name, among the parameters shown for the values set so far, at the top level or inside a shown collection, exactly one match, in this order: `Resource`, `Operation`, the scenario's settings in the order written, `Output`, then `Fields` with Selected Fields. An options parameter gets the option with that name, or else that value (`Detail` `Compact`, `Location Type` `Coordinates`, `Area Class` `Basic Statistical Unit`). A `number` parameter gets the number, any other the text (`Latitude` `60.3913`, `Altitude` `12`, `Harbour` `oslo`).
- `Fields` is set as in `test/acceptance/ROA-32/README.md`: a `string` parameter gets the names joined by a comma and a space (`AQI, units`), a `string` with `typeOptions.multipleValues` the list, a `multiOptions` the values of the matching options.
- `getNodeParameter(name, 0, fallback?)` reads the item's values. An unset parameter gives its `default`.
- The first call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` gets the recorded file: `{ statusCode, statusMessage: '', headers, body }` with the status and lower-case headers of its `.meta.json`, `body` a `Buffer` of the file, gzip-compressed when the recorded `content-encoding` is `gzip` (not for the Tide `.txt`), and `content-length` its size. Any later call gets 404 with an empty body. The request itself is not checked.

## What is read

- `execute` must not throw. Items are counted over all outputs, in order.
- "83 items, one per time step in the file": 83 items, and the file has 83 entries in `properties.timeseries`.
- "the same number of items as with Output Simplified": a second run of the same node with Output `Simplified` and the same recording gives at least one item and as many as the Selected Fields run.
- "exactly the keys": `Object.keys(json)` equals the names given, in any order, and `source` is an object.
- "units exactly": `units` is an object whose entries equal those given, in any order, each value compared with `toStrictEqual` (the units are strings, such as `"1"` and `"m"`). So `{}` is not the same as a missing `units`, and no extra entry may appear.
- "no item has the key units": at least one item, and no item's `Object.keys(json)` contains `units`.
