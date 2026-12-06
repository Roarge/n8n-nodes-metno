# ROA-14 acceptance tests: Weather Alert Get Many

Files:

- `alerts.feature` with `alerts.steps.mts`: the scenarios of criteria 1 to 9 as the issue gives them, in that order. Criterion 6 has two scenarios. There are no unit tests.

## How the node is found and run

- The node is found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). The fake execution context has the same members as in ROA-11, with one input item `{ json: {} }`. `getNodeParameter(name, 0, fallback?)` gives the value set, else the `default` of the shown top-level parameter with that name, else `fallback`, else throws. A dotted name walks into the value.
- `When the node runs for one input item` is the ROA-11 step. Right after it, an `AfterStep` hook in `alerts.steps.mts` runs the node again with this feature's settings and fake helpers. Only that second run is checked. The ROA-11 run before it sees no settings, so it runs the node's defaults. It must not hang or throw past `execute`. An error inside `execute` there is ignored.
- Every request, through `helpers.httpRequest` or `helpers.httpRequestWithAuthentication`, gets the answer the scenario gives: `{ statusCode, statusMessage: '', headers, body }` with `body` a `Buffer`. A recorded answer takes its status and lower-case headers from the `.meta.json`, and its body is gzip-compressed, because those headers say `content-encoding: gzip`. The answers of criteria 1 and 2 are plain UTF-8 with `content-type: application/json`. So `createMetRequester` in `transport.ts` works unchanged.

## How parameters are set

- Settings are applied in this order: `Resource`, `Operation`, then `Output` and `Include Geometry` when the scenario names them, then `Language` and the filters in the order the step gives them.
- A parameter is found by `displayName` among the parameters shown for the values set so far (shown as ROA-11 defines it). It may be a top-level parameter or an option of a shown parameter of `type: 'collection'`. Exactly one such match must exist. A value for a parameter inside a collection is stored as `{ ...collection, [name]: value }` under the collection's name.
- `Resource`, `Operation` and `Output` choose the option whose `name` is `Weather Alert`, `Get Many` or `Simplified`. The option values are yours to choose.
- Any other `options` parameter chooses the option whose `value` equals the given text, or if there is none, the one whose `name` equals it ignoring case. So Language uses `en` and `no` as values, and Risk Matrix Colour `yellow` may be an option with value `yellow` or one named `Yellow`.
- A `string` parameter gets the text (`'46'`, `'60.3913'`). A `boolean` gets `true`. Any other type gets a JavaScript number.
- Display names: `Language`, `Event`, `Incident Name`, `Geographic Domain`, `County`, `Latitude`, `Longitude`, `Risk Matrix Colour`, `Include Geometry`.
- Unset parameters give their `default`. In criterion 1 the defaults must add nothing but `lang=en` to the query.

## What is read

- The request: one request in total, method absent or `GET`, URL built as in ROA-11 (`url`, `baseURL`, `qs`). The query is split on `&` and compared as raw text, in any order.
- The output: every output of `execute` in order. An error thrown by `execute` fails the output steps. Items are found by position or by `json.id`. Values are compared with `toStrictEqual`. `source` and `pairedItem` are not checked.
- `Include Geometry`: `type` `boolean`, `default` `false`. With it on, `json.geometry` must deep-equal the `geometry` of the feature at the same position.
- `Language`: `type` `options`, option values exactly `en` and `no`, `default` `en`, and `description` contains `Frøya` and `Froeya`.
- `County`: `description` contains `no alerts`. The rest of criterion 8 is checked by review. The test only requires a non-empty description.
- Criterion 7: `execute` resolves without throwing, there are no items, and no item holds `error`.
