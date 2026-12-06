# ROA-26 acceptance tests: serve repeats from the store and revalidate with If-Modified-Since

Files:

- `repeats.feature` with `repeats.steps.mts`: the Background and the scenarios of criteria 1 to 7 in that order, as the issue gives them. Each scenario has a comment naming its criterion. There are no unit tests.
- All steps of `repeats.feature` are defined in `repeats.steps.mts`.
- The second example of criterion 2 (Detail Complete, a different URL) already passes before this issue is implemented. It guards against serving one URL from the entry of another.

## What the tests rely on

- The store is read only through `storedEntries(staticData)`, the named export of `nodes/MetNorwayWeather/store.ts`, with the entry properties and the comparison rules that `test/acceptance/ROA-25/README.md` gives (`url`, `body`, `status`, `lastModified`, `expires`, `date` as raw strings, and `fetchedAt`, `receivedAt`, `revalidatedAt`, `nextAllowedAt` as instants, either milliseconds or a string `Date.parse` reads). The entry is the one whose `url` is `https://api.met.no/weatherapi/locationforecast/2.0/compact?altitude=12&lat=60.3913&lon=5.3221`, and there must be exactly one such entry.
- The node is found and run as in ROA-25: `test/acceptance/ROA-11/package-loader.mts`, one input item `{ json: {} }`, `continueOnFail()` false, the node's own static data from `getWorkflowStaticData('node')`, saved with `JSON.stringify` after each run whether it failed or not, and given back as a fresh `JSON.parse` to the next run. Nothing may be kept outside static data between runs. The background node is named `MET Norway Weather`. The second node of criteria 4 and 7 is named `Second MET Norway Weather` and has static data of its own.
- Parameters are set by display name in the order `Resource`, `Operation`, `Detail`, `Latitude`, `Longitude`, `Altitude`, `Output`. Latitude, Longitude and Altitude are given as text to a `string` parameter and as a number to any other type. `Output` is set to the option named `Raw`, so a parameter with the display name `Output` must be shown for Forecast Get.
- The clock is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`), set to the scenario's time before each run and unchanged during it. Timers and `performance` are real. Read the current time, the receipt time and the time of a revalidation from `Date`.

## Requests and answers

- The node sends its requests through `this.helpers.httpRequestWithAuthentication` or `this.helpers.httpRequest`. The returned promise stays open until a step answers it, so a scenario can check the request before the answer. A request left without an answer at the end of a scenario is rejected with an error.
- The answer is `{ statusCode, statusMessage: '', headers, body }` with `body` a `Buffer`, whatever the status. Header names are lower case.
- The URL of a request is read from `options.url`, resolved against `options.baseURL` if that is set, with the values of `options.qs` added if that is set. "for X with lat A, lon B and altitude C": exactly one request in the run, `https://api.met.no`, the path `/weatherapi` followed by X (X is used as it is when it already starts with `/weatherapi/`), and exactly the query values `lat`, `lon` and `altitude` with those texts, in any order.
- Headers are read from `options.headers`, with names compared in any letter case and keys whose value is `undefined` ignored. "carries the header If-Modified-Since V": exactly one request in the run, and exactly one such header, whose value is the string V. "carries no If-Modified-Since header": exactly one request in the run, and no such header.
- "no request is sent": the run ended without calling either helper.
- "the recorded response X": status and headers of `X.meta.json`, the body gzip-compressed with `content-encoding: gzip` and `content-length` set to the compressed length. Criterion 7 is the same with status 203.
- Criterion 4, first run: status 200 with only `content-type: application/json`, `date`, `expires`, `last-modified` as given and `content-length`. The body is the plain bytes of `lf-compact-bergen.json`.
- The 304 of criteria 5 and 6: status 304, headers `date` and `expires` as given and no other header (no `content-type`, `content-encoding`, `content-length` or `last-modified`), and an empty `Buffer` as the body.

## What is read from the output

- "the node outputs one item": `execute` resolved, and its first output holds exactly one item. "whose data has the same content as F": `json.data` is `toStrictEqual` to `JSON.parse` of the recorded file F.
- `source.fromStore` is compared with `toBe(true)` or `toBe(false)`.
- `source.fetchedAt` and `source.revalidatedAt` with a time: a string matching `YYYY-MM-DDTHH:MM:SS` with optional fractions of a second and a final `Z`, denoting that instant.
- `source.revalidatedAt is null`: the key is present with the value `null`.
- `source.lastModified` is compared as an exact string, such as `2026-12-03T21:18:28Z`.
- Every Given that runs a node (the Background, criteria 4, 6 and 7) requires the run to end without failing.
