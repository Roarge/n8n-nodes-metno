# ROA-93 acceptance tests: the alert trigger keeps the pause after a 429 and the hold after a server fault

Files:

- `quiet.feature` with `quiet.steps.mts`: the five scenarios of criteria 1 to 4, in order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `quiet.steps.mts`.
- `before-change.test.mts`: criterion 5. One unit test for each scenario, checking the same outcomes. All five fail before the change.
- `harness.mts`: the trigger session, the answers and the checks, shared by both. It is not a test file.

The tests need no new file or exported name under `nodes/`. They run the trigger only, through `poll`, and never read its static data. All ten fail on the base branch at the first step that expects no request.

## How the trigger is run

- Found, created and given parameters as `test/acceptance/ROA-33/README.md` says (`trigger-loader.mts`, parameters by display name). Language by value (`en`, `no`). Include Alerts Active at Start is set off. Other parameters keep their `default`.
- A poll ("n8n polls the trigger") calls `poll` with `getMode()` `'trigger'` and `getActivationMode()` `'activate'`. A manual run calls the same `poll` with `getMode()` `'manual'` and `getActivationMode()` `'manual'`, as in ROA-34.
- `getWorkflowStaticData(type)` gives one object per type, shared by polls and manual runs for the whole scenario, and goes through `JSON.stringify` and `JSON.parse` after every run, failed or not. Nothing may be kept outside static data between runs.
- The clock is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`), standing still during a run. Timers are real.

## Answers

- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, and it resolves (never rejects) to `{ statusCode, statusMessage: '', headers, body }`, with lower-case headers and `body` a `Buffer`.
- A recorded answer has the status and the lower-case headers of the `.meta.json` and a gzip-compressed body, as those headers say `content-encoding: gzip`.
- "a 429", "a 502", "a 503": that status, only the headers `content-type: text/plain` and `date` (the fake clock at the request, `toUTCString()`), and the body `<status line>\nThe backend did not answer`, uncompressed.
- An answer stays the answer to every later request of the scenario until another is given. A request made before any answer is given gets a 503.
- The first poll of scenario 4 (Given) must send exactly one request and throw nothing.

## What is read

- "exactly one request is sent": the number of requests of the last run. "with no If-Modified-Since": also no such header in `options.headers` (any letter case, `undefined` values left out). "with If-Modified-Since V": exactly one such header, the string V. "for P?Q": the URL built from `url`, `baseURL` and `qs` as in ROA-11 is `https://api.met.no/weatherapi` + P before the `?`, and its query split on `&` holds exactly the pairs of Q.
- "raises the API error M with failure cause C": the error is a `NodeApiError`, `message` is M and `failure.cause` is C. "raises an input error whose message is M": a `NodeOperationError` with `message` exactly M.
- "raises nothing": `poll` did not throw. "emits nothing": `poll` resolved to `null` or to outputs holding no item.
- "emits exactly the N items whose ids are not in F": every item of every output, `json.id` compared as a set with the ids of the answer's file not in F.
- "returns 1 item with id I and sample true": exactly one item in all outputs, `json.id` I and `json.sample` the boolean `true`. With "source.fromStore B", `json.source.fromStore` is the boolean B.
