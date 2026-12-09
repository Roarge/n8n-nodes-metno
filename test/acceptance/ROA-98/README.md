# ROA-98 acceptance tests: Weather Alert Get takes no product minimum

Files:

- `cap-timing.feature` with `cap-timing.steps.mts`: the scenarios of criteria 1 and 2, as the issue gives them, each with a comment naming its criterion. Every step is defined in `cap-timing.steps.mts`.
- `scenarios.test.mts`: criterion 3. Two unit tests, one for each scenario, checking the same outcomes.
- `harness.mts`: the node session, the answers and the checks, shared by both. It is not a test file.

The tests need no new file or exported name under `nodes/`. Before the change every test fails at the next allowed time: criterion 1 reads `2026-12-03T22:01:00Z`, and the run at 21:57:00 of criterion 2 fails with `MET Norway allows this request again at 2026-12-03T22:01:00Z`.

## What the tests rely on

- The store is read only through `storedEntries(staticData)`, the named export of `nodes/MetNorwayWeather/store.ts`, as `test/acceptance/ROA-25/README.md` fixes it. "holds one entry, for the URL" means it returns exactly one entry and its `url` equals the text. "the entry holds the next allowed time" reads `nextAllowedAt` of that one entry, a number of milliseconds or a string `Date.parse` reads, compared as an instant. "N bodies are stored" counts the entries whose `body` is neither `undefined` nor `null`. "the entry of the first id holds no body" means no returned entry with the URL `https://api.met.no/weatherapi/metalerts/2.0/current?cap=2.49.0.1.578.0.261203220000.0847_1_0` has such a body. The entry may be returned without a body or not at all.
- The node is found with `test/acceptance/ROA-11/package-loader.mts`, named `MET Norway Weather`. `continueOnFail()` is `false` and `getMode()` is `'manual'`. Its `'node'` static data is saved with `JSON.stringify` after every run, failed or not, and given back as a fresh `JSON.parse`. Nothing may be kept outside static data between runs.
- For each input item `{ json: {} }`, these parameters are set by display name in this order: `Resource` `Weather Alert`, `Operation` `Get`, `Output` `Raw` (each the option of that `name`), and `Alert ID or URL`, which gets the id as text. `getNodeParameter(name, itemIndex, fallback?)` gives each item its own values.
- The 20 ids are `2.49.0.1.578.0.261203220000.0847_2_0` to `..._2_19`, in that order, in one run.

## Time

During a run, `Date`, `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval` and `performance` are vitest fakes starting at the run's time, and the clock jumps to any pending timer, so the spacing of requests moves the clock on. Between runs the timers are real.

## Answers

Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, answered at once with `{ statusCode, statusMessage: '', headers, body }`, `body` a `Buffer`, header names lower case. Every answer is the recorded `ma-cap-first-alert`: the status and headers of its `.meta.json`, the body of `ma-cap-first-alert.xml` gzip-compressed, `content-encoding: gzip`, `content-length` the compressed length. The run at 21:57:00, which has no MET answer step, gets that answer too if it sends a request.

## What is read

- "exactly one request is sent" and "no request is sent": the number of requests in the last run. "with no If-Modified-Since header": that request's `options.headers` hold no header of that name, in any letter case, ignoring keys whose value is `undefined`.
- "21 requests have been sent": in all runs of the scenario, and every run so far resolved with one item per input item.
- "the item fails with an input error whose message is M": `execute` rejected with a `NodeOperationError`, not a `NodeApiError`, whose `message` is exactly M.
- "the node outputs one item whose source.fromStore is false": `execute` resolved with one item in its first output, whose `json.source.fromStore` is the boolean `false`.
