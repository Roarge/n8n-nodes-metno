# ROA-75 acceptance tests: operation values and an action label as section 2 gives them

Files:

- `operations.feature` with `operations.steps.mts`: the scenarios of criteria 1, 2 and 3, as the issue gives them, each with a comment naming its criterion. Every step is defined in `operations.steps.mts`, so steps of the same text elsewhere do not run here.
- `old-values.test.mts`: criterion 1, the sentence after the scenarios. No Operation parameter offers `getMany`, `sun` or `moon`.
- `moon-phase.test.mts`: criterion 3, the sentence after the scenario. The four moon items each carry `moonphase` 302.98.
- `node-run.test.mts`: criterion 4. Each unit test runs every row of one scenario through the node and checks what the scenario checks. The tests of scenario 1 fail before the change. Those of scenarios 2 and 3 pass before it and after it.
- `harness.mts`: reads the parameters and runs the node for the files above. It is not a test file.

The tests rely on no new file or exported name under `nodes/`. They read the node description and run the node only.

## How parameters are read

- The node and the credential are found as `test/acceptance/ROA-11/README.md` says (`package-loader.mts`).
- Parameters are the top-level entries of `description.properties`. A parameter is shown when every key of `displayOptions.show` holds the current value and no key of `displayOptions.hide` does. Keys starting with `@` are ignored. A parameter that has not been set holds its `default`.
- `Resource`, `Operation` and `Output` are set to the `value` of the option whose `name` is the text of the scenario. Any other options parameter takes the option with that `value`, such as `en` and `marine`, or else the one with that name in any letter case. A string parameter gets the text, such as `'60.3913'` or `'+01:00'`.
- "its Operation parameter": the one top-level parameter with display name `Operation` shown once Resource is set. Exactly one is required. "it offers the option": exactly one option has that `name`, and its `value` and `action` equal the texts given. "its default": the parameter's `default`.
- "the parameters it shows": the display names of all shown top-level parameters once Resource and Operation are set, without `Resource` and `Operation`. They are compared with the list as a sorted list, so each name appears exactly once and nothing else is shown.
- `old-values.test.mts` checks every top-level parameter whose display name is `Operation` or whose name is `operation`.

## How the node is run

- The fake context is the one in `test/acceptance/ROA-71/README.md`. It gives one input item `{ json: {} }` and runs on real timers. Static data is fresh for each run, Continue On Fail is off, and the credential's Contact is `https://vaerlogg.no/kontakt`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request. The first gets the recorded answer: the status and headers of its `.meta.json`, a gzip-compressed body and `content-length` set to the compressed size. A later request gets 404 with an empty body.
- The URL of a request is `url`, joined with `baseURL` when `url` is relative, followed by the entries of `qs`. The address before `?` must be `https://api.met.no/weatherapi` followed by the recorded path. The query pairs are compared in any order, after `+` is read as a space and percent escapes are decoded. So the offset must go out as `%2B01:00` (or `%2B01%3A00`), never as `+01:00`.
- Items are counted over all outputs of `execute`, in order. If `execute` throws, the scenario fails. In `moon-phase.test.mts`, `json.moonphase` of each item must be the number `302.98`.
