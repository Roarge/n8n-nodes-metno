# ROA-11 acceptance tests: MET Norway Weather node, Forecast Get, Raw output

Files:

- `forecast.feature` with `forecast.steps.mts`: the scenarios of criteria 1 to 6, as the issue gives them. The Background step stands for the issue's assumption of a usable Contact.
- `package.test.mts`: unit tests for criteria 7, 8 and 9.
- `package-loader.mts`: shared helper that finds the node and the credential. It is not a test.

## How the node is found

- Every entry of `n8n.nodes` in `package.json` must have the form `dist/nodes/<dir>/<Name>.node.js`. The tests load `nodes/<dir>/<Name>.node.ts` with a dynamic `import()` and create the exported class `<Name>` with `new <Name>()`, without arguments. Exactly one listed node must have `description.displayName` equal to `MET Norway Weather`. `<dir>` and `<Name>` are yours to choose.
- The node is a plain `INodeType`, not a versioned node. The tests read `description.name`, `description.version`, `description.properties` and the method `execute`.
- The credential is found as in ROA-7: the one type in `n8n.credentials` with display name `MET Norway Weather API`, and its field with display name `Contact`.

## How parameters are set (criteria 1 to 5)

- Parameters are found by `displayName` among the top-level entries of `description.properties` that are shown for the values set so far. Shown means: every key of `displayOptions.show` holds the current value, and no key of `displayOptions.hide` does. Keys that start with `@` are ignored. `Resource`, `Operation`, `Detail`, `Output`, `Latitude`, `Longitude` and `Altitude` are set in that order. For each of them, exactly one parameter with that display name must be shown.
- For a parameter of `type: 'options'`, the value is the `value` of the option whose `name` is the text in the scenario: `Forecast`, `Get`, `Compact`, `Complete`, `Raw`.
- A `type: 'string'` parameter gets the number as text, such as `'60.3913'` or `'12'`. Any other type gets a JavaScript number.
- Not set: `Detail left at its default`, and Altitude in `Altitude left empty` and in the second item of criterion 5. `getNodeParameter` then returns the parameter's `default`, so the default of Altitude must mean that no altitude is sent.

## The fake execution context

`execute` is called with `this` set to an object with only these members:

- `getInputData()`: one `{ json: {} }` per input item.
- `getNodeParameter(name, itemIndex, fallback?)`: the value set for that item, else the `default` of the shown parameter with that `name`, else `fallback` if one was passed, else it throws. A dotted name walks into the value.
- `getNode()`: an `INode` with `type` `n8n-nodes-metno.<description.name>`.
- `getCredentials(type)`: `{ [<Contact field name>]: 'https://vaerlogg.no/kontakt' }` when `type` is the credential's `name`. It rejects for any other type.
- `continueOnFail()` returns `false`. `getWorkflowStaticData(type)` returns an object that is empty when the scenario starts. `getMode()` returns `'manual'`, `getTimezone()` returns `'UTC'`, `getExecutionCancelSignal()` returns `undefined`, and `logger` has no-op methods.
- `helpers.httpRequest(options)` and `helpers.httpRequestWithAuthentication(type, options)`: each call is one request. Both resolve to `{ statusCode, statusMessage: '', headers, body }` whatever the options, the same as the fake `send` of ROA-8. `headers` are the recorded headers with lower-case names. `body` is a `Buffer`, gzip-compressed when `content-encoding` is `gzip`, which it is for all three recordings. So `createMetRequester` in `nodes/MetNorwayWeather/transport.ts` works with these helpers unchanged.
- `helpers.returnJsonArray` and `helpers.constructExecutionMetaData`: simple versions of n8n's.

Answers: in criterion 4 every request gets `lf-compact-bergen`. In criterion 5 the first request gets `lf-complete-bergen` and the second gets `lf-complete-tokyo`, in the order they are sent. In criteria 1 to 3 a request gets the Locationforecast recording whose `.meta.json` request path equals its URL. Any other request gets 404 with an empty body. The scenarios run on the real clock.

## What is read from a request

- The URL is `options.url`. If `options.baseURL` is set and `url` is not absolute, the two are joined. Entries of `options.qs` are appended to the query. The part before `?` must equal the address in the scenario. The query, split on `&`, must hold exactly the pairs given, compared as raw text without decoding (`lat=60.3913`).
- The method is `options.method`. An absent method counts as GET.

## What is read from the output

- `execute` must resolve to an array of outputs, each an array of items. Items are counted over all outputs, in order. An error thrown by `execute` fails the output steps.
- Item `json` must have exactly the keys `data` and `source`. `data` must be `toStrictEqual` to `JSON.parse` of the recording. `source` must be a non-null object that is not an array. `pairedItem` is not checked.

## Criterion 6

The tests look at `description.properties`. There must be exactly one parameter with display name `Resource`, and exactly one with display name `Operation` whose `displayOptions.show.resource` contains `forecast`. In each, exactly one option must have the name given.

## Criteria 7 to 9

- `package.json`: the node is listed as above and `n8n.strict` is `true`. `dependencies` is absent or `{}`.
- `eslint.config.mjs` must equal `node_modules/@n8n/node-cli/dist/template/templates/shared/default/eslint.config.mjs` once runs of whitespace are made a single space and the text is trimmed. This is the same check `n8n-node lint` makes in strict mode.
- `npm run lint` runs as a child process from the top folder and must exit with 0. `NODE_ENV` and the `VITEST*` variables are removed from its environment, because `NODE_ENV=test` changes the n8n rules.
- Every `.ts`, `.mts`, `.cts`, `.js`, `.mjs` and `.cjs` file under `nodes/` and `credentials/` is scanned, and the node file must be among them. The files must contain no `eslint-disable` and no `eslint <rule>: off` or `: 0`. They must not contain `process.env`, `process['env']`, `import.meta.env` or a quoted `process` or `node:process` module name. They must not contain a quoted `fs`, `node:fs`, `fs/promises`, `fs-extra` or `graceful-fs` module name, a call such as `readFile(`, `writeFileSync(` or `readdirSync(`, or a call of `.createReadStream(`, `.createWriteStream(`, `.writeContentToFile(`, `.getStoragePath(` or `.resolvePath(`. Write no such text, comments included.
- `npx @n8n/scan-community-package` is not tested. It fetches the package from npm, and the test environment has no network.

## Step texts

All step files are loaded for every feature. The step texts of `forecast.feature` are defined in `forecast.steps.mts`, except `exactly one request is sent`. That step is defined in ROA-7 and ROA-8, and in these scenarios it counts `state.roa8.sent`, which these steps fill.
