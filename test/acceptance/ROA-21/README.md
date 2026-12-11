# ROA-21 acceptance tests: failing statuses and the stop after 403 or 429

Files:

- `errors.feature` with `errors.steps.mts`: the scenarios of criteria 1 to 10, in that order, as the issue gives them. The Background step (from ROA-11) stands for the issue's usable credential. There are no unit tests.

## How the node is run

- Everything `test/acceptance/ROA-11/README.md` fixes about finding, setting up and running the node still holds: the fake execution context, the HTTP helpers, how items are counted. Every scenario sets Resource `Forecast`, Operation `Get`, Detail `Compact` and Output `Raw`, then Latitude, Longitude and, where given, Altitude per item.
- Criteria 1 to 7 run through the ROA-11 step `the node runs for one input item`, so Continue On Fail is off and the error must be thrown by `execute`.
- Criteria 8 to 10 run through a copy of the ROA-11 runner in `errors.steps.mts`. The only difference is that `continueOnFail()` returns `true` (criteria 8, 10, and 9 with `on`) or `false` (9 with `off`). The step `the node runs` is also defined by ROA-11, so it is defined here with priority 1. Outside these scenarios it runs with Continue On Fail off, exactly as ROA-11 does.
- Requests are answered in the order they are sent. A request that the scenario gives no answer for gets the ROA-11 default: the Locationforecast recording for its URL, or 404 with an empty body.

## Answers

- Recorded (`lf-compact-lat91.txt`, `lf-compact-nolat.txt`, `lf-compact-bergen.json`): the file's bytes with the status and headers of its `.meta.json`. The body is gzip-compressed only when the recorded `content-encoding` is `gzip` (Bergen). The `.txt` bodies are plain.
- Described: the status, `content-type: text/plain;charset=UTF-8`, the `x-errorclass` the scenario gives (lower-case name) and `content-length`. No other header, and so no `retry-after`. Each line of the body ends with `\n` and is not compressed. The first line is the status and its reason phrase, such as `503 Service Unavailable`.

## What is read from an error (criteria 1 to 7, and 9 with `off`)

- "API error": the error thrown by `execute` must be an instance of `NodeApiError` from `n8n-workflow`. This is the choice the tests make for section 16. An input error (none here) would be a `NodeOperationError` that is not a `NodeApiError`.
- "the failure cause is X": `error.failure.cause === X`. "no failure cause": `error.failure?.cause` is `undefined`.
- "no retry time": `error.failure.retryAfterMs` and `error.failure.resetsAtEpochMs` are both `undefined`.
- "the message is": `error.message` equals the text exactly.
- "the description contains": `error.description` is a string holding the text as given. The 400 lines are given without MET's trailing space.
- Criterion 2: `error.description` contains `Contact` and `MET Norway Weather API`. Criterion 4: it contains none of `Norway`, `Nordic` or `Europe`, so it must not say `MET Norway` either. Criteria 2 and 5: the advice is checked by review, and the test only checks that the description is not empty.
- Criterion 9 with `off`: `execute` throws an error whose `message` is the text given. Its class is not checked there.

## What is read from the output (criteria 8 to 10, and 9 with `on`)

- `execute` must not throw. Items are counted over all outputs, in order.
- "holds the parsed body of lf-compact-bergen.json in data": `json.data` is `toStrictEqual` to `JSON.parse` of the file. Other keys are not checked.
- "the output item is {...}": the item's `json` is `toStrictEqual` to the object, so it has the one key `error`. `pairedItem` is not checked.
- "each of the three output items": exactly three items.
- Requests are counted with the ROA-11 step `exactly two requests are sent` and the ROA-7 step `exactly one request is sent`, both over the same list of sent requests.

## Version 2

`tests/ROA-21/v2` keeps one request and the error of the first output item in the `on` row of criterion 9, and no longer checks the second and third items. What the items after a 429 get moves to ROA-103.
