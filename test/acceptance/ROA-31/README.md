# ROA-31 acceptance tests: Subseasonal Forecast Get

Files:

- `subseasonal.feature` with `subseasonal.steps.mts`: the scenarios of criteria 1 to 4, one each, in that order, as the issue gives them. The Background step (from ROA-11) stands for the issue's usable credential. There are no unit tests.

## How the node is run

The node is found, set up and run as `test/acceptance/ROA-11/README.md` describes, through the step `the node runs` of ROA-21: the ROA-11 runner with Continue On Fail off. Everything those READMEs fix still holds: the fake execution context and HTTP helpers, how the URL and query are read, and how items are counted. In addition:

- `Resource` gets the option named `Subseasonal Forecast` and `Operation` the option named `Get` among the Operation parameters shown for it. Exactly one parameter each with display name `Latitude` and `Longitude` must be shown for Subseasonal Forecast Get. In criteria 2 to 4, exactly one parameter with display name `Output` must be shown, and it gets the option named `Simplified`. Option values are not checked here. The issue fixes them as `subseasonalForecast` and `get` (ROA-11).
- Criteria 1 (first example), 2 and 3 set `Altitude` to `12`, so exactly one parameter with display name `Altitude` must be shown for Subseasonal Forecast Get. In the `(empty)` example of criterion 1 and in criterion 4, Altitude is not set, so its `default` must mean that no altitude is sent. In criterion 1, Output is not set.
- Criterion 1 gives no answer from MET. Its requests get 404 with an empty body, and only the request is checked.
- `ss-complete-bergen.json` is served as ROA-11 serves a recording: status 200, its recorded headers, with a gzip body. `ss-complete-tokyo.txt` is served as ROA-21 serves a `.txt` recording: status 422, its recorded headers (`x-errorclass: Outsidegeographicarea`) and the plain body.

## What is read

- Request (criterion 1): exactly one. An absent method counts as GET. The address before `?` must be `https://api.met.no/weatherapi/subseasonal/1.0/complete`. The query must hold exactly the pairs given, in any order, compared as raw text.
- Items: each item's `json`, counted over all outputs of `execute` in order. `execute` must not throw in criteria 2 and 3. Values are compared with `toStrictEqual`, so `0`, `8.2` and `-1.3` must be numbers. `source`, `pairedItem`, `latitude`, `longitude`, `altitude` and `updated_at` are not checked.
- The values sit at the top level of `json`, beside `time` and `units`, named by R-OUT-07: `data.next_24_hours.details.<name>` becomes `next_24_hours_<name>` and `data.next_7_days.details.<name>` becomes `next_7_days_<name>`.
- `units` must be a plain object in every item that is read. "Holds" means the key is present. "Holds no field" and "no units entry" mean no key with that start is present. A key with the value `null`, `0` or `undefined` counts as present.
- Criterion 2, "item 1 holds 19 values": the values are every key of `json` other than `time`, `latitude`, `longitude`, `altitude`, `updated_at`, `units` and `source` (as in ROA-12). There must be exactly 19, of which 15 start with `next_24_hours_` and 4 with `next_7_days_`. So item 1 holds no other added field.
- Criterion 2, the table: each named field must hold the value given, and `units[field]` the unit given. Other fields of item 1 are not checked by the table.
- Criterion 3: items 1 to 20 must each hold `next_7_days_precipitation_amount` (its value is not checked). Items 21 to 26 must hold no key starting with `next_7_days_`, in `json` or in `units`. Item 26 must hold `next_24_hours_air_temperature_mean_percentile_10` equal to `-1.3` and `units` `celsius` for it.
- Criterion 4: the error thrown by `execute` must be a `NodeApiError` with `failure.cause` `configuration-invalid` and `message` exactly `The location is outside the area covered by Subseasonal Forecast` (these steps are from ROA-21). `description` must be a string containing `Norway`, `Sweden`, `Finland` and `Denmark` (this step is from ROA-24).

## Step texts

All step files are loaded for every feature. The Background step, `MET answers with test/fixtures/....json`, `it is a GET to ...` and `its query parameters are exactly ..., in any order` come from ROA-11. `exactly one request is sent` comes from ROA-7. `the node outputs exactly 26 items`, `the time of item n equals properties.timeseries[n-1].time of the file for every n from 1 to 26`, `item 1 has time ... and item 26 has time ...` and `item 20 has time ...` come from ROA-12. `item 1 holds these values and units entries:` and `the description names ... as the coverage` come from ROA-24. `the node runs`, `MET answers with test/fixtures/....txt`, `the item fails with an API error`, `the failure cause is ...` and `the message is ...` come from ROA-21. The three `Subseasonal Forecast Get with ...` steps and the four other steps of criteria 2 and 3 are defined in `subseasonal.steps.mts`.
