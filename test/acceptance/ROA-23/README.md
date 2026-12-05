# ROA-23 acceptance tests: Ocean Forecast Get

Files:

- `ocean.feature` with `ocean.steps.mts`: the scenarios of criteria 1 to 8, one each, in that order, as the issue gives them. Criterion 7 is one Scenario Outline with two examples. There are no unit tests.

## How the node is run

The node is found, set up and run by the ROA-11 step `the node runs for one input item`, as `test/acceptance/ROA-11/README.md` describes: the fake execution context with Continue On Fail off, the HTTP helpers that record each request, how the URL and query are read and how items are counted. Everything that README fixes still holds. In addition:

- `Resource` gets the option named `Ocean Forecast` and `Operation` the option named `Get` among the Operation parameters shown for it. Exactly one parameter each with display name `Latitude` and `Longitude` must be shown for Ocean Forecast Get. In criteria 2 to 8 exactly one parameter with display name `Output` must be shown, and it gets the option named `Simplified` or `Raw`. Option values are yours to choose. In criterion 1 Output is not set.
- Latitude and Longitude are given as the text in the scenario (`60.40004`), which a `type: 'string'` field gets unchanged and any other type gets as a number.
- Criterion 1 gives no answer from MET. Its request gets 404 with an empty body, and only the request is checked.
- A recording is served with the status and headers of its `.meta.json` (lower-case names). The `.json` bodies are gzip-compressed, as their `content-encoding` says. The `.txt` body of criterion 8 is plain, with its `x-errorclass` header.
- The described answer (criteria 4 and 7): status 200, only the headers `content-type: application/json` and `content-length`, and the uncompressed UTF-8 JSON of `of-complete-sea.json` with `geometry.coordinates` replaced by `[4.5, 60.4]`. Everything else stays as recorded.

## What is read

- Request: exactly one. An absent method counts as GET. The address before `?` must be `https://api.met.no/weatherapi/oceanforecast/2.0/complete`. The query, split on `&`, must hold exactly the pairs given, in any order, compared as raw text.
- Items: each item's `json`, counted over all outputs of `execute` in order. `execute` must not throw in criteria 2, 3, 4, 6 and 7. Values are compared with `toStrictEqual`: `latitude`, `longitude`, `requestedLatitude`, `requestedLongitude` and the values must be numbers, `snapped` a boolean. `pairedItem` and fields not named are not checked.
- Criterion 2: item n has the `time` of entry n of `properties.timeseries`. In item 1 each field of the table sits at the top level of `json`, and `units[field]` holds the unit. "Has no field" means the key is absent from `json`; `null` or `undefined` counts as present.
- Criteria 3 and 4 check every item. `requestedLatitude` and `requestedLongitude` are the coordinates as sent after rounding, so `60.4` and `4.5` in criterion 4.
- Criterion 5: `execute` must throw a `NodeOperationError` that is not a `NodeApiError`, with `failure.cause` `configuration-invalid` (pass it with the `failure` option) and `message` exactly `There is no ocean forecast for this location`. `description` must be a string that contains `sea` and `coast`, compared without regard to case. The rest of the wording is checked by review. No item may be output.
- Criterion 6: exactly one item, whose `json.data.properties.meta.error` is `no data at the given location`.
- Criterion 7: every item's `json.source` is an object whose `derived` is `["snapped"]` and whose `derivedNote` is the text of the scenario, for both values of `snapped`. Other keys of `source` are not checked.
- Criterion 8: `execute` must throw a `NodeApiError` with `failure.cause` `configuration-invalid`, `message` exactly `The location is outside the area covered by Ocean Forecast`, and a string `description` that contains `Northern and Western Europe`.

## Step texts

All step files are loaded for every feature. Steps from other issues used here: `the node runs for one input item` (ROA-11); `it sends one GET request to ...`, `the query holds exactly ...`, `every item holds ...` for numbers and `the item fails with an input error` (ROA-18); `the node does not fail` (ROA-24); `the item fails with an API error` and `the message is ...` (ROA-21); `each item's source.derived is exactly ...` and `each item's source.derivedNote is exactly ...` (ROA-19). All other steps are defined in `ocean.steps.mts`. Three of them are defined there with priority 1 and match only this feature's texts: `MET answers with the recorded response test/fixtures/oceanforecast/....json (status n)`, `every item holds snapped true|false` and `the message is "There is no ocean forecast for this location"`.
