# ROA-95 acceptance tests: the alert trigger's sample from the store counts as use

Files:

- `sample-use.feature` with `sample-use.steps.mts`: the scenarios of criteria 1 and 2, as the issue gives them, each with a comment naming its criterion. Every step is defined in `sample-use.steps.mts`.
- `before-change.test.mts`: criterion 3. One unit test for each scenario, checking the same outcomes.
- `harness.mts`: shared support, not a test file.

The tests need no new file or exported name under `nodes/`. Before the change all four fail at the step "the store keeps the body of /metalerts/2.0/example.json?lang=en": the 21st body has removed the example URL's body.

## What the tests rely on

- The trigger runs through `TriggerSession` of `test/acceptance/ROA-93/harness.mts`, as `test/acceptance/ROA-93/README.md` describes: `poll` in trigger mode for a poll, in manual mode for a manual run, Include Alerts Active at Start off, static data shared by every run of a scenario and saved through `JSON.stringify` and `JSON.parse` after every run, failed or not, fake `Date` only, real timers. The answers and the checks of requests, errors, items and samples are those of that README.
- "County is V" sets the parameter with display name `County` to the string V (`01`, `20`, ...) for the runs after it. The polls of "n8n polls the trigger with County A to B, every 10 minutes from T" do the same for each county before each poll.
- The store is read with `storedEntries`, the existing named export of `nodes/MetNorwayWeather/store.ts`, called on each object that `getWorkflowStaticData(type)` gave (every type), with the results put together.
- "N bodies are stored": the entries whose `body` is neither `undefined` nor `null`.
- "the store keeps the body of P": some entry has `url` exactly `https://api.met.no/weatherapi` + P and a body as above. "does not keep": no such entry.
- Each unit test has 60 s of real time.
