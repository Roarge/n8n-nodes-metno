# ROA-89 acceptance tests: a 204 sets the next allowed time of its URL

Files:

- `next-allowed.feature` with `next-allowed.steps.mts`: the seven scenarios of criteria 1 to 5, as the issue gives them, each with a comment naming its criterion. Every step is defined in `next-allowed.steps.mts`.
- `scenarios.test.mts`: criterion 6. Seven unit tests, one for each scenario, checking the same outcomes.
- `harness.mts`: the answers of the issue's table, a common view of a run and the checks, shared by both. It is not a test file.

The tests need no new file or exported name under `nodes/`, and they never read the static data. They run the MET Norway Weather node through `execute` and the trigger through `poll`. Before the change every test fails at the same step: the first run that should send no request (22:00:00, 21:47:00, 12:10:00, 21:47:00, 12:12:00, 22:10:00, 12:05:00) sends one.

## How the node and the trigger are run

- The MET Norway Weather node runs through `WeatherSession` of `test/acceptance/ROA-87/harness.mts`, as `test/acceptance/ROA-87/README.md` says: one input item, `continueOnFail()` `false`, parameters by display name, Language by value, fake `Date` and timers during a run starting at the clock of the step. Every request must be for the URL the issue gives, with exactly that query.
- The trigger runs through `TriggerSession` of `test/acceptance/ROA-80/harness.mts`, as `test/acceptance/ROA-80/README.md` says: a poll with `getMode()` `'trigger'` and `getActivationMode()` `'activate'`, a manual run through the same `poll` with `'manual'` for both, fake `Date` standing still during a run, real timers. Every request of a poll must be for `https://api.met.no/weatherapi/metalerts/2.0/current.json` and every request of a manual run for `https://api.met.no/weatherapi/metalerts/2.0/example.json`, each with exactly the query `lang=<Language>`, method absent or `GET`. The earlier poll at 21:19:31 must send exactly one request and must not throw.
- Static data is kept from one run to the next as JSON, failed run or not. Nothing may be kept outside static data between runs.
- The answer given stays the answer to every later request until another is given, so a run that should send nothing but sends a request gets the 204 given before it.

## Answers

- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, resolving to `{ statusCode, statusMessage: '', headers, body }`, lower-case headers, `body` a `Buffer`.
- A recorded answer: status and lower-case headers of its `.meta.json`, body gzip-compressed (`content-encoding: gzip`), `content-length` the compressed length.
- The described answers have an empty `Buffer` as body, `content-length` `0`, and only these other headers, `date` and `expires` written with `toUTCString()`:
  - a 204: status 204, no other header.
  - a 204 that expires in 20 minutes: status 204, `date` the clock, `expires` 20 minutes later.
  - a 204 that expires in 1 minute: status 204, `date` the clock, `expires` 1 minute later.
  - a 304: status 304, `date` the clock, `expires` 30 minutes later.
  For the node, the clock is the fake clock when the request is sent. For the trigger, it is the clock of the scenario when the answer is given, which is the clock of the run.

## What is read

- "exactly one request is sent": one call of the HTTP helpers in that run. "no request is sent": none.
- If-Modified-Since: from `options.headers`, names in any letter case, `undefined` values left out. "with If-Modified-Since V": exactly one request with exactly one such header, the string V. "with no If-Modified-Since": exactly one request with none.
- "raises nothing": the run did not throw.
- "raises an input error whose message is M": the run threw an instance of `NodeOperationError` (from `n8n-workflow`) whose `message` is M.
- "it gives N items" and "it gives no items": the run did not throw and all its outputs together hold N items (0 for none). "each with source.fromStore true": every item's `json.source.fromStore` is the boolean `true`. "and source.lastModified V": also `json.source.lastModified` is the string V.
- "the trigger emits nothing" and "it returns no item": `poll` resolved to `null` or to outputs that hold no item, or threw and resolved to nothing.
- The 24 items: no throw, exactly 24 items over all outputs, their `json.id` values as a set the ids of `ma-current-nofilter-ims.json` not in `ma-current-nofilter.json`.
- "it returns 1 item with id I and sample true": no throw, exactly one item over all outputs, `json.id` I and `json.sample` the boolean `true`. With "and source.fromStore true", also `json.source.fromStore` the boolean `true`.
