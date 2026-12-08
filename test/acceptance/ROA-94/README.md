# ROA-94 acceptance tests: Include Geometry for Weather Alert Get Examples

Files:

- `examples.feature` with `roa94.steps.mts`: the scenarios of criteria 1, 2 and 3 as the issue gives them, each with a comment naming its criterion. Every step is defined in `roa94.steps.mts`, so steps of the same text elsewhere do not run here.
- `node-run.test.mts`: criterion 4. One unit test per scenario, each running every check of that scenario (all three rows of the outline in one test) through the node.
- `harness.mts`: reads the parameters, runs the node and checks the items for both files above. It is not a test file. It uses `test/acceptance/ROA-11/package-loader.mts` and `test/acceptance/ROA-34/harness.mts`.

The tests rely on no new file or exported name under `nodes/`. They read the node description and run the node only.

## Parameters

- The node is found as `test/acceptance/ROA-11/README.md` says. Parameters are the top-level entries of `description.properties`, shown as in ROA-34: every key of `displayOptions.show` holds the current value and no key of `displayOptions.hide` does, keys starting with `@` ignored, an unset parameter holding its `default`.
- `Resource`, `Operation` and `Output` take the option whose `name` is `Weather Alert`, `Get Examples` and `Simplified`, `Raw` or `Selected Fields`. `Language` takes the option with value `en`.
- Criterion 1: the display names of all shown top-level parameters other than `Resource` and `Operation` are compared, as a sorted list, with the row. Exactly one shown top-level parameter has display name `Include Geometry`. It has `type` `'boolean'`, `default` `false`, `name` `'includeGeometry'` and `description` exactly the text of the issue.
- In a run, settings are applied in the order `Resource`, `Operation`, `Output`, `Include Geometry` (boolean `true`, when the scenario switches it on) and `Language`. A parameter is set only if exactly one parameter with that display name is shown at that point, so Include Geometry must be shown for Get Examples with Output Simplified.

## How the node is run

- The fake context is that of ROA-34 for the action node: one input item `{ json: {} }`, `continueOnFail()` `false`, `getMode()` `'manual'`, the credential's Contact `https://vaerlogg.no/kontakt`, `getNodeParameter(name, 0, fallback?)` giving the value set, else the shown default, else the fallback.
- `getWorkflowStaticData(type)` gives one object per type. In each scenario the static data is kept from one run to the next, saved through `JSON.stringify` and `JSON.parse` after each run.
- Every request of every run, through `helpers.httpRequest` or `helpers.httpRequestWithAuthentication`, gets the recorded answer of `ma-example-en.json`: the status and lower-case headers of its `.meta.json`, the body gzip-compressed and `content-length` set to the compressed size.
- The clock of criterion 3 is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`), set before each run. Timers are real. Criterion 2 runs on the real clock.

## What is read

- Requests: each call of a helper is one request. The URL is `url`, joined with `baseURL` when relative, then `qs`. Method absent or `GET`. The query is split on `&` and compared as raw text.
- Items: every item of every output of `execute`, in order. If `execute` throws, the check fails. `json.id` is compared in order with the ids of the recorded features.
- Geometry: `json.geometry` of each item is compared with `toStrictEqual` to the `geometry` of the feature at the same position. The first item's `geometry.type` is `Polygon` and `geometry.coordinates[0][0]` is `[10.579112, 65.471135]`.
- "no item has a field named": no key of that name in `json`.
- `json.source.fromStore` must be the boolean `true` on every item of the second run of criterion 3.

## Criterion 4

Each test of `node-run.test.mts` fails on the code before the change, as Include Geometry is not shown for Get Examples. That ROA-14, ROA-34 and ROA-75 pass unchanged is checked by their own tests, which this directory does not repeat.
