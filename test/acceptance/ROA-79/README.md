# ROA-79 acceptance tests: the alert trigger keys its state by feed URL

Files:

- `feeds.feature` with `feeds.steps.mts`: the scenarios of criteria 1 to 5, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `feeds.steps.mts`, so steps of the same text elsewhere do not run here.
- `before-change.test.mts`: criterion 6. Six unit tests, one for each scenario and one for each row of the outline of criterion 2. They check the same outcomes as the scenarios. All six fail before the change.
- `harness.mts`: the trigger session, the answers and the checks, shared by both. It is not a test file.

The tests need no new file or exported name under `nodes/`. They run the trigger only, through `poll`, and never read its static data.

## How the trigger is run

- Found, created and given parameters as `test/acceptance/ROA-33/README.md` says (`trigger-loader.mts`, parameters by display name). Language by value (`en`, `no`), Geographic Domain by the option name (`Marine` is value `marine`, `Any` is value `''`). Unset parameters give their `default`.
- The fake poll context is the one from ROA-33, with `getMode()` `'trigger'` and `getActivationMode()` `'activate'`. `getWorkflowStaticData(type)` gives one object per type. It lasts for the whole scenario and goes through `JSON.stringify` and `JSON.parse` after every poll.
- "its Geographic Domain was then changed to X, and its static data was kept": the next polls get the new value from `getNodeParameter` and `getNode().parameters`. The static data stays as it is. Nothing else happens between the polls. In particular there is no new activation.
- The clock is vitest's fake `Date` (`vi.useFakeTimers({ toFake: ['Date'] })`), standing still during a poll. Timers are real. Read the time of a request and of a poll from `Date`.

## Answers

- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, and it resolves to `{ statusCode, statusMessage: '', headers, body }`, with lower-case headers and `body` a `Buffer`.
- A recorded answer has the status and the lower-case headers of the `.meta.json` and a gzip-compressed body, because those headers say `content-encoding: gzip`.
- A described 200 (criteria 3 and 4) has a plain UTF-8 body and only `content-type` `application/json;charset=UTF-8`, `content-length` and the headers the step names.
- The 203 of criterion 5 is the recorded answer of `ma-current-nofilter.json` with its status set to 203. All its headers are kept, among them `last-modified` `Thu, 03 Dec 2026 21:18:33 GMT`, `date` 21:19:30 and `expires` 21:20:05.
- An answer stays the answer to every later request of the scenario until another is given. So the third poll of criterion 4 gets the same described 200. Its outcome is not checked.
- Each earlier poll given in a Given step must send exactly one request and must not throw. What it emits is not checked.
- The first poll after a step that says "MET answers" must send exactly one request.

## What is read

- Requests: headers from `options.headers`, names in any letter case, `undefined` values left out. "the request carries If-Modified-Since V", and "exactly one request is sent, carrying If-Modified-Since V": exactly one request, with exactly one such header, the string V. "carries no If-Modified-Since header": exactly one request, with no such header.
- The URL is built from `url`, `baseURL` and `qs` as in ROA-11. "to A with the query Q": the part before `?` equals A. "with the query Q": the query, split on `&`, holds exactly the pairs of Q, as raw text in any order. The method is not checked.
- "emits nothing and raises nothing", "emits 0 items" and "their ids are none": `poll` resolves to `null` without throwing. An empty list does not count.
- Emitted items are every item of every output `poll` resolves to, each `{ json }`. Their `json.id` values are compared as sets.
