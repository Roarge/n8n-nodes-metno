# ROA-103 acceptance tests: after a 429 the later items get the stored body or the pause message

Files:

- `pause.feature` with `pause.steps.mts`: the scenarios of criteria 1 to 4, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `pause.steps.mts`.
- `before-change.test.mts`: criterion 5. One unit test runs each of the scenarios of criteria 1, 2 (both rows), 3 and 4 through the node again with the same checks. The first three fail before the change, the fourth passes before and after it.
- `harness.mts`: the fake execution context, the answers, the inputs and the checks. It is not a test file. It reuses `test/acceptance/ROA-11/package-loader.mts` and `recordedAnswer`, `recordedEntries`, `requestUrl`, `splitUrl`, `pairedIndex` and `comparable` of `test/acceptance/ROA-71/harness.mts`.

The tests rely on no new file or exported name under `nodes/`. They run the node only.

## How the node is run

- The node and the credential are found as in ROA-11. Node named `MET Norway Weather`, one `{ json: {} }` per input item, `continueOnFail()` `true` unless the scenario says off.
- Parameters per input item, by display name, among those shown for the values set so far, exactly one match, as in `test/acceptance/ROA-71/README.md`: `Resource`, `Operation`, `Output` `Simplified` (chosen by option name), then the item's settings in the order written. `Detail` `Compact` gives `compact`, `Language` `en`. A string parameter gets the text as written (`'60.3913'`, `'12'`, County `'46'`). Altitude left empty is not set and keeps its default. Weather Alert sets only Language and County; Geographic Domain keeps its default.
- Static data: `getWorkflowStaticData('node')` starts as `{}` in a scenario's first run. After every run, failed or not, it is saved with `JSON.stringify` and given back as a fresh `JSON.parse` in the next run of the same scenario. Nothing else is kept between runs.
- Time: during a run only `Date` is faked (`vi.useFakeTimers({ toFake: ['Date'] })`), set to the scenario's clock, and it does not move during the run. Timers are real. So the 429's received time is exactly the clock, and the pause ends exactly 10 minutes later.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, answered with `{ statusCode, statusMessage: '', headers, body }`, lower-case headers, `body` a `Buffer`. "MET answers with" an answer: every request of the run gets it. "MET answers the first request with": the first request gets it, a later one 404 with an empty body.

## Answers

- Recorded `lf-compact-bergen.json`: status and headers of its `.meta.json`, body gzip-compressed, `content-length` its compressed size.
- A 429: status 429, `content-type: text/plain;charset=UTF-8`, `content-length: 3`, body `429`, no `retry-after`.
- A 429 in br: the same with `content-encoding: br` and ten bytes the node does not decode.

## What is read

- "exactly one request is sent": one call of the HTTP helpers in that run. "for input item 0": its path is `https://api.met.no/weatherapi/locationforecast/2.0/compact` and its query holds `lat=59.9139` and `lon=10.7522`, decoded.
- "the node outputs N items": `execute` resolved, with N items over all outputs, in order.
- An error item: `json` `toStrictEqual` `{ error: <message> }`. "paired with input item n": `pairedItem` is `n`, `{ item: n }` or a list of exactly one `{ item: n }`. "first", "second", "third" are positions 0, 1, 2; "next" follows the item the previous step read; "last" is the final item.
- "the simplified items of lf-compact-bergen.json": the items of a separate run of the Bergen input alone (Detail Compact, Latitude 60.3913, Longitude 5.3221, Altitude 12), empty store, Continue On Fail off, clock 2026-12-03T21:18:29Z, the recording as answer. That run must send exactly the recorded request, not fail and give 83 items with no `error` key. The output items are compared with them in order, `json` `toStrictEqual` with `source.fetchedAt` and `source.fromStore` left out, and each must have `source.fromStore` `true` and be paired with input item 1.
- "the node stops with the API error": `execute` throws an instance of `NodeApiError` whose `message` is exactly the text.
- Criterion 5 also names the acceptance tests of ROA-21 and ROA-68 at their v2 tags and those of ROA-26, ROA-28, ROA-32, ROA-71, ROA-93 and ROA-99. They are their own files and run unchanged.
