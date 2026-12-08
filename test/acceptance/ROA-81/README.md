# ROA-81 acceptance tests: a 304 keeps ids that left the alert feed from being forgotten

Files:

- `ids.feature` with `ids.steps.mts`: the scenarios of criteria 1 and 2, as the issue gives them, each with a comment naming its criterion. Every step is defined in `ids.steps.mts`.
- `scenarios.test.mts`: criterion 3. Four unit tests, one for scenario 1 and one for each row of scenario 2. They check the same outcomes as the scenarios.
- `harness.mts`: the answers and the checks, shared by both. It is not a test file. It runs the trigger through the trigger session of `test/acceptance/ROA-79/harness.mts`.

The tests need no new file or exported name under `nodes/`. They run the trigger only, through `poll`, and never read its static data. Before the change, scenario 1 and its unit test fail at the last check: the poll of 11 December emits nothing. Scenario 2 and its three unit tests pass before the change, as the issue says, and must still pass after it.

## How the trigger is run

As `test/acceptance/ROA-79/README.md` says: the trigger is found through `package.json`, parameters are set by display name and Language by value, the fake poll context has `getMode()` `'trigger'`, and the static data lasts for the whole scenario and goes through `JSON.stringify` and `JSON.parse` after every poll. The clock is vitest's fake `Date`, standing still during a poll. Timers are real.

## Answers

- A recorded answer has the status and lower-case headers of the `.meta.json` and a gzip-compressed body.
- Each earlier poll of a Given step must send exactly one request and must not throw. What it emits is not checked.
- A 304 has only `date` and `expires`, with the values the step gives, and an empty body.
- The 200 of 11 December has the plain body of `ma-current-nofilter.json`, with only `content-type`, `last-modified` and `content-length`.
- The 200 of 21:35 in scenario 2 has the text of the row (`{}`, `null` or `{"features":[{}]}`) as a plain UTF-8 body, with only `content-type`, `last-modified` and `content-length`. What that poll emits or raises is not checked, only that it sends exactly one request.
- The first poll after a step that says "MET answers" must send exactly one request.

## What is read

- "the request carries If-Modified-Since V" and "exactly one request is sent, carrying If-Modified-Since V": exactly one request, with exactly one such header, the string V, read from `options.headers` in any letter case.
- "emits nothing and raises nothing": `poll` resolves to `null` without throwing. An empty list does not count.
- "emits exactly the 18 items whose ids are in A and not in B": `poll` resolves to outputs holding 18 items in all, and their `json.id` values, as a set, are the ids of A that B does not hold.
