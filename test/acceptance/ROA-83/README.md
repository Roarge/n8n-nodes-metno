# ROA-83 acceptance tests: the alert trigger's items carry their source

Files:

- `source.feature` with `source.steps.mts`: the four scenarios of criteria 1 to 3, as the issue gives them, each with a comment naming its criterion. Every step is defined in `source.steps.mts`.
- `scenarios.test.mts`: criterion 4. Four unit tests, one for each scenario, checking the same outcomes.
- `harness.mts`: the trigger session, the answers and the checks, shared by both. It is not a test file.

The tests need no new file or exported name under `nodes/`. They run the trigger only, through `poll`, and never read its static data. Before the change every test fails at the source check: a poll's items hold no `source`, and the sample of a manual run answered with 203 has no `warning`.

## How the trigger is run

As `test/acceptance/ROA-34/README.md` says for the trigger: found through `package.json` (`test/acceptance/ROA-33/trigger-loader.mts`), parameters set by display name and Language by value, `poll` called with a fake context. A poll has `getMode()` `'trigger'` and `getActivationMode()` `'activate'`. A manual run calls the same `poll` with `getMode()` `'manual'` and `getActivationMode()` `'manual'`. Static data lasts for the whole scenario and goes through `JSON.stringify` and `JSON.parse` after every run. Requests are answered through `helpers.httpRequestWithAuthentication` or `helpers.httpRequest`. The clock is vitest's fake `Date`, standing still during a run. Timers are real.

## Answers

- A recorded answer has the status and lower-case headers of the `.meta.json` and a gzip-compressed body.
- "MET answers with status 203 and the body and the other headers of F": the recorded answer of F with status 203 in place of 200.
- The earlier poll of a Given step must send exactly one request and must not throw. What it emits is not checked.
- The first run after a step that says "MET answers" must send exactly one request.

## What is read

- Emitted items are every item of every output `poll` resolves to, as `{ json }`. Ids (`json.id`) are compared as sets.
- "it returns 1 item with id I and sample true": one item in all, `json.id` equal to I, `json.sample` the boolean `true`.
- "the source of the answer at T": `json.source` is an object whose keys are exactly `fetchedAt`, `revalidatedAt`, `expires`, `lastModified`, `fromStore`, `product`, `attribution` and `licenceUrl`, plus `warning` only where the step ends in "and the warning".
  - `fetchedAt` is a string of the form `YYYY-MM-DDTHH:MM:SS`, optional fractions, then `Z` or `+00:00`, and `Date.parse` of it equals `Date.parse(T)`. `buildSource` gives such a string.
  - `revalidatedAt` is `null`, `fromStore` is `false`, `product` is `metalerts/2.0`, `attribution` is `Data from MET Norway`, `licenceUrl` is `https://api.met.no/license_data.html`.
  - `expires` and `lastModified` equal the strings of the step exactly, such as `2026-12-03T21:20:05Z` (what `httpDateToIso` gives).
  - `warning` is `MET Norway marks this product version as deprecated or in beta.` (`deprecatedWarning`).
- "each of them" checks every emitted item of the poll. "the item" checks the one item of the manual run.
