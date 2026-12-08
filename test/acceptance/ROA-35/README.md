# ROA-35 acceptance tests: the node as an AI agent tool, with clear English wording

Files:

- `wording.feature` with `wording.steps.mts`: the scenarios of criteria 1 to 12, in that order, each with a comment naming its criterion. Every step is defined in `wording.steps.mts`.
- `harness.mts`: loading, reading parameters and running the node. It is not a test file. It uses `test/acceptance/ROA-11/package-loader.mts` and the answers of `test/acceptance/ROA-32/harness.mts`.

One scenario name differs from the issue. `n8n's conventions for booleans and placeholders` is named `The n8n conventions for booleans and placeholders`, because scenario names may not contain quotation marks.

## What is loaded

- Every entry of `n8n.nodes` (`dist/nodes/<dir>/<Name>.node.js`, loaded from `nodes/<dir>/<Name>.node.ts` as the exported class `<Name>`) and of `n8n.credentials` (`dist/credentials/<Name>.credentials.js`, loaded from `credentials/<Name>.credentials.ts` as the exported class `<Name>`). For a node, its `description` is read. For a credential, the instance is read.
- "Every parameter" means each entry of `properties`, plus the entries in the `options` of a `collection` and in the `values` of each option of a `fixedCollection`, at any depth.
- A parameter is shown when every key of `displayOptions.show` holds the current value and no key of `displayOptions.hide` does. Keys starting with `@` are ignored. A value that is not set takes the `default` of the shown parameter. Resource, Operation and Output choose an option by its name. Any other options parameter chooses by value, or else by name, ignoring case.
- Phrases are matched ignoring letter case.

## What is read

- 1: `description.usableAsTool === true` on the node with display name `MET Norway Weather`. A node is a trigger when its `group` includes `trigger`, when `polling` is `true`, when it has `webhooks`, or when its `name` ends in `Trigger`. Each trigger's `usableAsTool` must be `undefined`.
- 2: the node's `description.description`, and the `description` of the one shown `Latitude` and the one shown `Longitude` for each row. Air Quality also sets Location Type `Coordinates`.
- 3: each parameter's `description`, except for these: parameters named `resource` and `operation`, parameters of type `notice`, and the top-level parameter named `county` that is shown for Weather Alert Get Many. The description must be a non-empty string that contains `e.g.`. Whether it says what the value is, and its unit or format, is checked by review.
- 4: the `description` of every parameter shown for the resource with Operation Get and every other value at its default, including parameters inside shown collections. At least one description must contain each phrase. Option descriptions do not count.
- 5: every parameter of every listed node and credential, read as in 3. A `boolean` parameter's `description` must start with `Whether`. Every `placeholder` key must hold a string starting with `e.g.`.
- 6: in every listed node and credential, these texts are read: the top-level `description`, and each parameter's `description` and `hint`, each option's `description`, and each `fixedCollection` group's `description`. None may match `/\b(errors?|problems?|failures?|mistakes?)\b/i`.
- 7 and 8: `execute` runs with Continue On Fail off, real timers and one `{ json: {} }` per item. Parameters are set in this order: Resource, Operation `Get`, Output `Simplified`, then the settings as written. A credential `{ <Contact field>: 'https://vaerlogg.no/kontakt' }` is used, or `MyTestApp` where the scenario says so. `helpers.httpRequest(options)` and `helpers.httpRequestWithAuthentication(type, options)` return `{ statusCode, statusMessage: '', headers, body: Buffer }`. Recorded answers are built as in ROA-32. "The item fails": `execute` throws an `Error`. Where nothing is sent, no request is made. The thrown `message`, and its `description` if it has one, must not match the pattern of 6.
- 8: each request is answered by its options. If `JSON.stringify(options)` contains `35.6762`, it gets `nc-complete-tokyo`, else `nc-complete-bergen`. The thrown error's `context.itemIndex` is `2`, which `NodeApiError` and `NodeOperationError` set from their `itemIndex` option. Its `message` is exactly as given.
- 9: checked by review. The steps only load the listed types and check that `docs/` holds `.md` pages.
- 10: Text Forecast Get. For every Forecast Type option, chosen by name, exactly one top-level `Language` parameter of type `options` is shown for `Coast` and `Sea`, with a `name` other than Forecast Type's. For the other options, no `Language` is shown at any depth. Its `default` is the value of its option named `English`. The option descriptions of `Land Overview` and `Severe Weather Outlook` must contain `Norwegian` and `language`. `Norwegian` must be in either Forecast Type's `description` or the descriptions of both the `Coast` and `Sea` options.
- 11: Simplified items. The first item's `json` has the given values, compared with `toBe`.
- 12: the `description` of the option named `Norwegian` of the `Language` parameter shown for Weather Alert Get Many contains `Norwegian`. The `description` of the option named `Get` of the `Operation` parameter shown for Air Quality contains `Norwegian`, `name` and `path`.
