# ROA-25 acceptance tests: a store of last responses and the next allowed request time

Files:

- `store.feature` with `store.steps.mts`: the scenarios of criteria 1 to 12 in that order, as the issue gives them. Criterion 3 has two (the outline and `Two spellings of the same point share one entry`). Each scenario has a comment naming its criterion. There are no unit tests.
- All steps of `store.feature` are defined in `store.steps.mts`. Definitions here win over those of the shared directories with the same text.

## What the tests fix that the issue leaves open

The layout inside workflow static data is yours to choose. Record it in `docs/decisions/ROA-25.md`. The tests read the store only through this function:

- File `nodes/MetNorwayWeather/store.ts`, named export `storedEntries(staticData)`. It takes the node's workflow static data object (as `getWorkflowStaticData('node')` returned it, after a JSON round trip, see below) and returns an array with one plain object per stored entry, in any order. The function must not change its argument.
- Each object has these properties:
  - `url`: the normalised request URL as a string, such as `https://api.met.no/weatherapi/locationforecast/2.0/compact?altitude=12&lat=60.3913&lon=5.3221`.
  - `body`: the stored body as the parsed JSON value. Compared with `toStrictEqual` to `JSON.parse` of the recording.
  - `status`: the stored status as a number (`200`, `203`).
  - `lastModified`, `expires`, `date`: the raw header values as strings, exactly as received. Compared with `toBe`.
  - `fetchedAt`, `receivedAt` (the receipt time), `nextAllowedAt` (the next allowed time): each a number of milliseconds since the epoch or a string `Date.parse` reads. They are compared as instants, so `2026-12-03T21:48:53Z`, `2026-12-03T21:48:53.000Z` and `1796334533000` are all accepted.
  - `revalidatedAt`: for "no revalidatedAt time", `null` or `undefined` (or absent).
- How a missing `Expires`, `Date` or `Last-Modified` appears in the object is not checked.

## How the node is run

- The node and the credential are found with `test/acceptance/ROA-11/package-loader.mts`, as ROA-11 describes. One input item `{ json: {} }`. Parameters are set by display name, in the order `Resource`, `Operation`, `Detail`, `Language`, `Latitude`, `Longitude`, `Altitude`, as ROA-11 does: a `string` parameter gets the number as text, any other non-options type a number. An options parameter takes the option with that name, else with that value, else with that name ignoring case (`Forecast`, `Get`, `Compact`, `Complete`, `Nowcast`, `Weather Alert`, `Get Many`, `en`). `Altitude (empty)` and `no Altitude` leave Altitude unset. Output and the alert filters are never set, so their defaults apply.
- The fake execution context is that of ROA-11, with these differences: `getNode()` gives the node the scenario's name (`MET Norway Weather`, `Forecast A`, `Forecast B`), `continueOnFail()` is `false`, and every request gets the scenario's answer whatever its URL.
- `getWorkflowStaticData('node')` returns the node's own object and `getWorkflowStaticData('global')` an object shared by all nodes of the workflow. The store must be kept in the `'node'` one. After each run, failed or not, both are saved with `JSON.stringify`, and the next run and `storedEntries` get a fresh `JSON.parse` of that text. So the store must hold only JSON values (no `Buffer`, `Date` or `Map`), and nothing may be kept outside static data between runs.
- "the item fails": `execute` rejects. Its message is not checked.
- The clock is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`), set to the scenario's time before the run and unchanged during it. Timers and `performance` are real. Read the receipt time and `fetchedAt` from `Date`.

## Answers

- "the recorded response X": status and headers of `X.meta.json` (lower-case names), the body gzip-compressed with `content-encoding: gzip` and `content-length` set to the compressed length.
- Criterion 10: the same with status 203.
- Criteria 5, 6 and 7: status 200, `content-type: application/json`, `content-length`, and only the headers the scenario names. `(header absent)` means the header is not sent. The body is the plain uncompressed bytes of the named recording.
- Criteria 11 and 12, text answers: the status, `content-type` as given, `content-length` and the text as the body, uncompressed.
- Criterion 11, last example: the headers of `lf-compact-bergen-ims.meta.json` with `content-type: application/json`, and the first 1000 bytes of `lf-compact-bergen-ims.json` gzip-compressed, so the body arrives whole but is not valid JSON.

## What is read

- "holds exactly one entry, for the URL", "still holds exactly one entry" and "holds one entry, for the URL": `storedEntries` returns exactly one entry and its `url` equals the text.
- "the entry holds …": `storedEntries` returns exactly one entry, and the property named holds the value.
- "holds no entry for": no entry has that `url`.
- Criterion 2: exactly two requests in total, the first by `Forecast A` and the second by `Forecast B`, and each node's own static data holds exactly one entry with the times given.
- Criterion 3, second scenario, and criteria 9 and 11: "the node of scenario 1 ran" and "the entry of scenario 1" run the node with the settings of scenario 1 at the given time, answered with `lf-compact-bergen`. That run must not fail. Criterion 11 then requires `storedEntries` to return exactly one entry, `toStrictEqual` to what it returned after that first run.
