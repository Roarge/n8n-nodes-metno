# ROA-18 acceptance tests: Sun and Moon operations

Files:

- `sun-moon.feature` with `sun-moon.steps.mts`: the scenarios of criteria 1 to 9, as the issue gives them, in that order. There are no unit tests.

## How the node is run

The node is found, set up and run by the ROA-11 step `the node runs for one input item`, exactly as `test/acceptance/ROA-11/README.md` describes: the fake execution context, the HTTP helpers that record each request, how the URL and query are read and how items are counted. Everything that README fixes still holds. In addition:

- `Resource` gets the option named `Sun and Moon`. `Operation` gets the option named `Get Sun Events` or `Get Moon Events`, among the Operation parameters shown for that Resource. `Output` gets the option named `Simplified` where the scenario says so, and is otherwise left at its default. Option values are yours to choose.
- `Latitude` and `Longitude` must be shown for both operations and are set as in ROA-11. Detail and Altitude are not set.
- Exactly one parameter with display name `Date` and exactly one with display name `Offset` must be shown for both operations. Each gets the text of the scenario as its value, whatever its `type`. "empty" means the empty text `''`. In criterion 3 Offset is not set, so its `default` applies. A plain `type: 'string'` field is expected.
- Criteria 1 to 3 give no answer from MET, so every request there gets 404 with an empty body. Only the request, or that none was sent, is checked.
- Criteria 4 to 9 give no parameters for the item. The tests set Latitude, Longitude, Date and Offset from the query of the request in the `.meta.json` of the recording named, decoded, so `offset=%2B01:00` sets Offset to `+01:00`. Where that query has no offset (both Longyearbyen recordings), Offset is the empty text. So criterion 4 runs with `60.3913`, `5.3221`, `2026-12-04`, `+01:00`, and criterion 7 with `78.2232`, `15.6267`, `2026-12-04`, empty.
- A recorded answer has the recorded status and headers and a gzip body, as in ROA-11. A described answer (criteria 6, 8 and 9) has status 200, only the headers `content-type: application/json` and `content-length`, and the uncompressed UTF-8 JSON body made as the scenario says. All other keys of the body stay as recorded.

## What is read

- Requests: there must be exactly one. An absent method counts as GET. The address before `?` must equal the one given. The query, split on `&`, must hold exactly the pairs given, in any order, compared as raw text. So `+` must go out as `%2B` and the colon unencoded. Do not put `offset` into `options.qs`.
- Criterion 3: `execute` must throw (Continue On Fail is off) an error that is a `NodeOperationError` and not a `NodeApiError`, and no request may be sent. Message text is not checked.
- Items: each item's `json` is read. `source`, `pairedItem` and any field not named are not checked.
- A value written as a number must be a JavaScript number (`latitude 60.3913`, `azimuth 137.83`). `true` and `false` must be booleans. Text in quotes, and table cells such as `2026-12-04T09:22+01:00`, must be equal strings. Comparison is `toStrictEqual`.
- Tables (criteria 4, 5 and 7): row n describes item n. In criteria 4 and 5 a blank cell means the key is not in `json` at all. In criterion 7 a blank cell is not checked, and `null` means the key is present with the value `null`.
- "each present with the value null" means the key is in `json` and its value is `null`.
- "the X item" is the one item whose `event` is X. There must be exactly one.

## Step texts

All step files are loaded for every feature. `the node runs for one input item` comes from ROA-11 and `no request is sent` from ROA-7, which these steps feed through `state.roa11` and `state.roa7`. All other steps of `sun-moon.feature` are defined in `sun-moon.steps.mts`.
