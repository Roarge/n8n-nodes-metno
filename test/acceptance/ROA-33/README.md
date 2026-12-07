# ROA-33 acceptance tests: MET Norway Weather Alert Trigger

Files:

- `trigger.feature` with `trigger.steps.mts`: the scenarios of criteria 1 to 9 as the issue gives them, in that order. There are no unit tests.
- `trigger-loader.mts`: finds the trigger. It is not a test and defines no steps.

## How the trigger is found

- Every entry of `n8n.nodes` in `package.json` must have the form `dist/nodes/<dir>/<Name>.node.js`. The tests load `nodes/<dir>/<Name>.node.ts` and create the exported class `<Name>` with `new <Name>()`. Exactly one listed node must have `description.displayName` equal to `MET Norway Weather Alert Trigger`. `<dir>` and `<Name>` are yours to choose.
- It is a plain `INodeType`, not a versioned node. The tests read `description.name`, `version`, `polling`, `group`, `credentials` and `properties`, and the method `poll`.
- The credential is the one ROA-11 finds: the type in `n8n.credentials` with display name `MET Norway Weather API`, and its field with display name `Contact`.

## Criterion 1

- A polling trigger: `description.polling` is `true`, `poll` is a function, and `description.group` contains `trigger`.
- `description.credentials` has an entry whose `name` is the credential's `name`.
- Each display name in the step must match exactly one parameter shown with all parameters at their defaults, either a top-level parameter or an option of a shown parameter of `type: 'collection'`.
- `Language` has `default` `'en'`. `Include Geometry` and `Include Alerts Active at Start` have `type: 'boolean'` and `default` `false`.

## How parameters are set

- A parameter is found by `displayName` as above, among the parameters shown for the values set so far (shown as ROA-11 defines it). A value inside a collection is stored as `{ ...collection, [name]: value }` under the collection's name.
- An `options` parameter chooses the option whose `value` equals the text, or if there is none, the one whose `name` equals it ignoring case. So Language uses the values `en` and `no`, and Geographic Domain `land` may be an option with value `land` or one named `Land`.
- A `string` parameter gets the text (County gets `'3'`). A `boolean` gets `true` for `on` and `false` for `off`. Any other type gets a number.
- Unset parameters give their `default`.

## The fake poll context

`poll` is called with `this` set to an object with only these members:

- `getNodeParameter(name, fallback?)`, as in `IPollFunctions`, with no item index: the value set, else the `default` of the shown top-level parameter with that `name`, else `fallback` if one was passed, else it throws. A dotted name walks into the value.
- `getNode()`: an `INode` with `name` `MET Norway Weather Alert Trigger`, `type` `n8n-nodes-metno.<description.name>` and the parameters set.
- `getCredentials(type)`: `{ [<Contact field name>]: 'https://vaerlogg.no/kontakt' }` for the credential's `name`. It rejects for any other type.
- `getWorkflowStaticData(type)`: one object per `type`. It is empty when the scenario starts and lasts for the whole scenario. After each poll it goes through `JSON.stringify` and `JSON.parse`, as n8n saves it, so the next poll sees only what survives JSON.
- `getMode()` returns `'trigger'`, `getActivationMode()` returns `'activate'`, `getTimezone()` returns `'UTC'`, and `logger` has no-op methods.
- `helpers.httpRequest(options)` and `helpers.httpRequestWithAuthentication(type, options)`: each call is one request. Both resolve to `{ statusCode, statusMessage: '', headers, body }` whatever the options, with lower-case `headers` and `body` a `Buffer`, as in ROA-11 and ROA-14. So `createMetRequester` in `nodes/MetNorwayWeather/transport.ts` works unchanged. `helpers.returnJsonArray` is a simple version of n8n's.

## Answers and the clock

- A recorded answer takes its status and headers from the `.meta.json`, and its body is gzip-compressed, because those headers say `content-encoding: gzip`. A described answer is plain UTF-8 with `content-type: application/json` (and `last-modified` in criterion 6). The 503 of criterion 9 has an empty body and only `content-length: 0`.
- The clock is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`), set to the scenario's time and standing still during a poll. Timers are real. Read the time of a request and of a poll from `Date`.
- A step such as `its first poll at <time> was answered with <file>` sets the clock and runs a real poll with that recorded answer. It must send exactly one request and not throw. The 503 poll of criterion 9 must send exactly one request and may throw.
- When a scenario says `MET answers`, the poll of `When n8n polls the trigger` must send exactly one request. `MET would answer` (criterion 8) sets no such check.

## What is read

- The request: method absent or `GET`, URL built as in ROA-11 (`url`, `baseURL`, `qs`). The part before `?` must equal the address. The query is split on `&` and compared as raw text, in any order.
- Emitting nothing, and emitting 0 items, means `poll` resolves to `null` without throwing, as n8n starts no execution then. An empty list does not count.
- Emitted items are the items of every output `poll` resolves to, in order, each `{ json }`. They are found by `json.id`, their ids are compared as sets, and values with `toStrictEqual`, so `awarenessLevel` is the number `3` and `county` the array `["18", "55"]`. `source` and `pairedItem` are not checked.
- With Include Geometry on, `json.geometry.type` of the named item is read.
