# ROA-99 acceptance tests: the alert trigger keeps a pause and a hold after an answer it cannot decode

Files:

- `br-overload.feature` with `br-overload.steps.mts`: the scenarios of criteria 1 to 4, in order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `br-overload.steps.mts`.
- `before-change.test.mts`: criterion 5. One unit test for each scenario, and one for each row of the outline of criterion 1, so seven, checking the same outcomes. All seven fail before the change.
- `harness.mts`: the answers in br and the check of a failure by its message. It re-exports the trigger session and the other checks of `test/acceptance/ROA-93/harness.mts`. It is not a test file.

The tests need no new file or exported name under `nodes/`. They run the trigger only, through `poll`, and never read its static data. On the base branch every test fails at the first step that expects no request, and every step before it passes.

## How the trigger is run, and what is read

Exactly as `test/acceptance/ROA-93/README.md` says, with that directory's harness: parameters by display name, Include Alerts Active at Start off, a poll is `poll` with `getMode()` `'trigger'`, a manual run is `poll` with `getMode()` `'manual'`, one static data object per type kept for the whole scenario and passed through JSON after every run, failed or not, a fake `Date`, and each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` one request that resolves (never rejects) to `{ statusCode, statusMessage: '', headers, body }` with `body` a `Buffer`.

## Answers in br

"a 429 in br", "a 502 in br", "a 503 in br", "a 504 in br": that status, exactly the lower-case headers `content-type: text/plain`, `content-encoding: br` and `date` (the fake clock at the request, `toUTCString()`), and the body `<status line>\nThe backend did not answer`, not compressed. The status lines are those of the issue's table.

## Failures

- "the run fails with the message M" and "the poll fails with the message M": `poll` threw an object, of any class, whose `message` is exactly M. M is "The answer from MET Norway uses an unsupported Content-Encoding: br".
- "raises an input error whose message is M": a `NodeOperationError` with `message` exactly M.

The acceptance tests of ROA-93 and ROA-97 that criterion 5 names are their own files, run unchanged.
