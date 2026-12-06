# ROA-72 acceptance tests: a 304 or an empty body sent with gzip encoding

Files:

- `empty-body.feature` with `empty-body.steps.mts`: the scenarios of criteria 1 and 2, as the issue gives them, each with a comment naming its criterion. Every step is defined in `empty-body.steps.mts`, so steps of the same text elsewhere do not run here.
- `before-change.test.mts`: criterion 3. Two unit tests run the settings and answers of criterion 1 and of both rows of criterion 2 through the node again and check the same outcomes.
- `harness.mts`: the fake execution context, the answers and the checks, shared by both. It is not a test file.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). One input item `{ json: {} }`, `continueOnFail()` returns `false`, and the node's static data comes from `getWorkflowStaticData('node')`. It is saved with `JSON.stringify` after each run, whether the run failed or not, and given back as a fresh `JSON.parse` to the next run. Nothing may be kept outside static data between runs. The node is named `MET Norway Weather`.
- Parameters are set by display name in the order `Resource`, `Operation`, `Forecast Type`, `Language`, `Geographic Domain`, `Output`, each only when the scenario names it. An option is chosen by its name, else by its value: `Text Forecast`, `Land Overview`, `Weather Alert`, `Get Many`, `Raw` and `Simplified` by name, Language `en` and Geographic Domain `marine` by value. Exactly one parameter with each display name must be shown. Unset parameters give their `default`; for Text Forecast that means Operation `Get`.
- The node sends its requests through `this.helpers.httpRequestWithAuthentication` or `this.helpers.httpRequest`. The answer is `{ statusCode, statusMessage: '', headers, body }`, with lower-case header names and `body` a `Buffer`, whatever the status.
- Criterion 1: the clock is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`), set to the given time before each run and unchanged during it. Timers are real. Criterion 2 does not fake the clock.

## Answers

- Criterion 1, first run: status 200 and the headers of `tf-landoverview.meta.json`, the body of `tf-landoverview.json` gzip-compressed, and `content-length` set to the compressed length.
- Criterion 1, second run: status 304 and the headers of `tf-landoverview-ims.meta.json` unchanged (`content-encoding: gzip` included, no `content-length`), and an empty `Buffer` as the body. The request waits for this answer until the If-Modified-Since check is done.
- Criterion 2: status 200, only the headers `content-type: application/json` and `content-encoding: gzip` or `deflate`, and an empty `Buffer` as the body.

## What is read

- "one request is sent, with the header If-Modified-Since V": exactly one request in the second run, and in `options.headers` (names in any letter case, `undefined` values ignored) exactly one such header, whose value is the string V.
- Items are counted over all outputs of `execute`, in order. `execute` must not throw. "outputs one item and does not fail": exactly one item, whose `json` is an object without an `error` key. "outputs no items": zero items. "the item does not fail": `execute` did not throw and no item has an `error` key in its `json`.
- `json.data` is `toStrictEqual` to `JSON.parse` of `tf-landoverview.json`. `source.fromStore` must be `true` itself. `source.fetchedAt` and `source.revalidatedAt`: a string matching `YYYY-MM-DDTHH:MM:SS` with optional fractions and then `Z`, denoting the given instant. `source.lastModified` is compared as the exact string `2026-12-03T21:09:08Z`.
- The store is read through `storedEntries(staticData)` of `nodes/MetNorwayWeather/store.ts`, as in ROA-25 and ROA-26. Exactly one entry must have `url` `https://api.met.no/weatherapi/textforecast/3.0/landoverview.json`, and its `nextAllowedAt` (milliseconds, or a string `Date.parse` reads) must be the instant `2026-12-03T22:46:42Z`.
