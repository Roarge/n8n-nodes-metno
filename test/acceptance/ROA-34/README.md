# ROA-34 acceptance tests: conditional polls, failed polls and samples of the alert trigger

Files:

- `trigger.feature`: the scenarios of criteria 1 to 6, in that order, as the issue gives them.
- `examples.feature`: the scenarios of criteria 7 and 8.
- `roa34.steps.mts`: every step of both feature files. There are no unit tests.
- `harness.mts`: parameters, answers, request URLs and headers. It is not a test and defines no steps.

The four examples of criterion 3 already pass on the base branch, as the ROA-33 trigger raises the
section 9 errors and keeps its ids. They guard that behaviour while the poll changes.

## The trigger (criteria 1 to 6)

- Found as `test/acceptance/ROA-33/README.md` says (`trigger-loader.mts`), parameters set by display name the same way, and `poll` called with the same fake context, with these differences:
  - A poll ("n8n polls the trigger") has `getMode()` `'trigger'` and `getActivationMode()` `'activate'`. A manual run ("the trigger runs in manual mode") calls the same `poll` with `getMode()` `'manual'` and `getActivationMode()` `'manual'`. The node must tell them apart by `this.getMode() === 'manual'`.
  - Static data comes from `getWorkflowStaticData(type)`, one object per type for the whole scenario, saved through `JSON.stringify` and `JSON.parse` after every poll and every manual run, failed or not. Manual runs see and keep the same static data as polls.
- Answers: a recorded answer has the status and lower-case headers of its `.meta.json` and a gzip-compressed body. A described 200 has only `content-type: application/json`, `content-length` and, where given, `last-modified`. The 304 of criterion 2 has only `date` and `expires` and an empty body. The failing answers of criterion 3 have only `content-length: 0` and an empty body.
- The answer given stays the answer to every later request of the scenario until another is given. The first run after a step that says "MET answers" must send exactly one request. The third poll of criterion 1 gets the answer of the second.
- Earlier runs given in a `Given` step (first poll, the polls "as in scenario 1", the manual run at 21:28) must each send exactly one request and not throw.
- Headers are read from `options.headers`, names in any letter case, `undefined` values ignored. "carries If-Modified-Since V": exactly one request, exactly one such header, the string V. "carries no If-Modified-Since header": exactly one request, no such header.
- The URL is built from `url`, `baseURL` and `qs`. "the query holds exactly lang=en": the query split on `&`, compared as raw text.
- "emits nothing" and "emits nothing and raises nothing": `poll` resolves to `null` without throwing. In criterion 3, after the error step, "emits nothing" means `poll` threw and gave no output.
- "raises an API error": `poll` throws an instance of `NodeApiError` from `n8n-workflow`, `error.message` equals the text, and `error.failure?.cause` equals the cause, or is `undefined` for `none`.
- Emitted items are every item of every output `poll` resolves to, as `{ json }`. Ids are compared as sets.
- A manual run "returns N item(s)": `poll` resolves to a list of outputs holding N items in total. The table is read from `json`: a string field must equal the text, a number or boolean must give the text through `String`. `sample` must be the boolean `true`. In criterion 6, `json.source.fromStore` must be `true`.

## The action node (criteria 7 and 8)

- Found as `test/acceptance/ROA-11/README.md` says, run once with one input item `{ json: {} }`, `continueOnFail()` `false`, fresh static data, real timers, and `getNodeParameter(name, 0, fallback?)` as in ROA-14.
- Parameters in this order: `Resource` the option named `Weather Alert`, `Operation` the option named `Get Examples`, `Output` the option named `Simplified` in criterion 7 only (criterion 8 keeps the default), then `Language` by option value (`en`, `no`).
- Items are every item of every output, in order. Criterion 7 compares `json.id` in order with the features of `ma-example-en.json`, the third item's fields as for the trigger above, `county` with `toStrictEqual(["46"])`, and checks that no item has the keys `resources`, `geometry`, `altitude_above_sea_level` or `ceiling_above_sea_level`.
