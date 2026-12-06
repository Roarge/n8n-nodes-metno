# ROA-30 acceptance tests: Air Quality Get

Files:

- `air-quality.feature` with `air-quality.steps.mts`: the scenarios of criteria 1 to 10, one each, in that order, as the issue gives them. There are no unit tests.
- The node and credential are found with `test/acceptance/ROA-11/package-loader.mts`, as `test/acceptance/ROA-11/README.md` describes. Every step text is defined in `air-quality.steps.mts`, with priority -1.

## How the node is run

- The fake execution context is the one in `test/acceptance/ROA-11/README.md`, for one input item, with Continue On Fail off. `httpRequest` and `httpRequestWithAuthentication` each count as one request and resolve to `{ statusCode, statusMessage: '', headers, body }` with `body` a `Buffer`.
- Parameters are set in this order, each found among the top-level parameters shown for the values set so far (`displayOptions.show` and `hide`, keys starting with `@` ignored): `Resource`, `Operation`, `Output`, `Location Type`, `Latitude`, `Longitude`, the area class, `Station`, `Variable`. Only those the scenario names are set. Each one that is set must be shown exactly once.
- By display name: `Resource` gets the option named `Air Quality`, `Operation` the option named `Get`, `Output` the option named `Simplified`, and `Location Type` the option named `Coordinates` or `Station`. `Latitude` and `Longitude` get the number as text when `type` is `'string'`, or else as a number. `Station` gets the text `ABC123`.
- `Variable`: when its `type` is `'options'` it gets the option whose `value` is `no2_concentration`. When it is `'multiOptions'` it gets `['no2_concentration']`. For any other type it gets the text. `Variable empty` means exactly one `Variable` parameter must be shown, and it is left at its `default`. So the default must mean that no `filter_vars` is sent. This applies with Location Type Station as well.
- The area class: its display name is yours. The tests find it as the one shown parameter of `type: 'options'` whose option values include `grunnkrets`, `fylke`, `kommune` and `delomrade`, and set it by option value. It must be shown for Location Type Coordinates. When the area class is left at its default (criterion 1, first row, and criterion 3), `areaclass=grunnkrets` must still be sent.
- Parameters that are not set get their `default`. Output is not set in criteria 1 to 3, 9 and 10.

## Answers

- No answer given (criteria 1 to 3): every request gets 404 with an empty body. Only the request is checked.
- Recorded (`aq-point-bergen.json`, `aq-point-tokyo.json`): the file's bytes with the status and headers of its `.meta.json`, gzip-compressed only when the recorded `content-encoding` is `gzip` (Bergen).
- Described (criteria 7 and 10): the status, `content-type: application/json` and `content-length`, and no other header. The body is plain JSON, not compressed. In criterion 7 it is the Bergen body with `data.time[0].reason` replaced.

## What is read

- Request: exactly one. An absent method counts as GET. The address before `?` must be `https://api.met.no/weatherapi/airqualityforecast/0.1/`, with the trailing slash. `options.url` is joined with `options.baseURL` when `url` is not absolute, and `options.qs` entries are appended. The query, split on `&`, must hold exactly the pairs given, in any order, compared as raw text.
- Criterion 4: the one `Resource` parameter's option named `Air Quality` gives a value. The one parameter named `Operation` whose `displayOptions.show.resource` contains that value must have exactly one option named `Get`. Its `description` must be a string that contains `MET`, `change` and `without notice`. The rest of the wording is checked by review.
- Items: each item's `json`, counted over all outputs of `execute` in order. `execute` must not throw in criteria 5 to 8. Values are compared with `toStrictEqual`, so numbers must be numbers.
- Criterion 5: exactly 57 items, and item n holds `from` and `to` equal to those of `data.time[n-1]`. `reftime` comes from `meta.reftime`, because the entries have none of their own.
- Variable fields: the keys of an item's `json` that are the name of a variable in any entry of the body served. Item 1 must hold exactly the 37 keys of `data.time[0].variables`, each equal to its `value`. Item 56 must hold exactly the 9 names given. Other keys are not limited.
- `units` must be a plain object. `units[name]` must equal the given unit text.
- "Holds" a field means the key is present. "Has no field" means the key is absent. A key with the value `undefined` counts as present. `reasonVariables` and `reasonSources` must be arrays equal to the ones given.
- Criterion 8: every item holds `locationName`, `areaclass`, `areacode` and `path` as strings, and `latitude` 60.3913 and `longitude` 5.3221 as numbers.
- Errors (criteria 9 and 10): `execute` must throw an instance of `NodeApiError` from `n8n-workflow`. "The failure cause" is `error.failure.cause`, "the message" is `error.message`, and "the description" is `error.description`, which must be a string. In criterion 9, `Norway` must still appear in the description after every `MET Norway` is removed from it.

## Found in the recorded response

The daily entries 56 and 57 of `aq-point-bergen.json` have no `reason` key at all, though the issue and the specification say `reason` is null. Treat an absent `reason` like a null one.
