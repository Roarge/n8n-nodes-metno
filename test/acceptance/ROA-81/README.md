# ROA-81 acceptance tests: a 304 keeps ids that left the alert feed from being forgotten

Files:

- `trigger.feature` with `trigger.steps.mts`: the scenario of criterion 1, as the issue gives it. Every step is defined in `trigger.steps.mts`.
- `before-change.test.mts`: criterion 2. One unit test that runs the same scenario and checks the same outcomes. It fails before the change.
- `harness.mts`: support shared by both. It is not a test file. It uses the trigger session and checks of `test/acceptance/ROA-79/harness.mts` unchanged, so everything that file's README says about how the trigger is run, answered and read holds here too.

The tests need no new file or exported name under `nodes/`. They run the trigger only, through `poll`, and never read its static data.

## What the tests fix

- The trigger runs with Language `no` (by value) and Include Alerts Active at Start off. Other parameters keep their `default`.
- The two earlier polls are given the recorded answers of `ma-current-nofilter.json` and `ma-current-nofilter-ims.json`: status 200, the lower-case headers of the `.meta.json`, and a gzip-compressed body. Each must send exactly one request and must not throw.
- The 304 of 9 December has an empty body and only the headers `date` and `expires`. The poll must send exactly one request with exactly one `If-Modified-Since`, `Thu, 03 Dec 2026 21:51:27 GMT`, and `poll` must resolve to `null` without throwing.
- The 200 of 11 December has a plain UTF-8 body (the body of `ma-current-nofilter.json`) and only the headers `content-type` `application/json;charset=UTF-8`, `content-length` and `last-modified` `Fri, 11 Dec 2026 11:59:00 GMT`. The poll must send exactly one request. Its emitted items, every item of every output `poll` resolves to, must have exactly the 18 `json.id` values of `ma-current-nofilter.json` that `ma-current-nofilter-ims.json` does not hold, compared as sets.
- The clock is vitest's fake `Date`, standing still during a poll.
