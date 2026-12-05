# ROA-24 acceptance tests: Nowcast Get

Files:

- `nowcast.feature` with `nowcast.steps.mts`: the scenarios of criteria 1 to 6, one each, in that order, as the issue gives them. The Background step (from ROA-11) stands for the issue's usable credential. There are no unit tests.

## How the node is run

The node is found, set up and run as `test/acceptance/ROA-11/README.md` describes, through the step `the node runs` of ROA-21: the ROA-11 runner with Continue On Fail off. Everything those READMEs fix still holds: the fake execution context and HTTP helpers, how the URL and query are read, and how items are counted. In addition:

- `Resource` gets the option named `Nowcast` and `Operation` the option named `Get` among the Operation parameters shown for it. Exactly one parameter each with display name `Latitude` and `Longitude` must be shown for Nowcast Get. In criteria 2 to 6, exactly one parameter with display name `Output` must be shown, and it gets the option named `Simplified`. Option values are not checked here. The issue fixes them as `nowcast` and `get` (ROA-11).
- Criterion 1 sets `Altitude` to `4` in the first example, so exactly one parameter with display name `Altitude` must be shown for Nowcast Get. In the `(empty)` example Altitude is not set, so its `default` must mean that no altitude is sent. Output and Detail are not set, and nothing is checked about them.
- Criterion 1 gives no answer from MET. Its requests get 404 with an empty body, and only the request is checked.
- `nc-complete-bergen.json` is served as ROA-11 serves a recording: its status and headers, with a gzip body. `nc-complete-tokyo.txt` is served as ROA-21 serves a `.txt` recording: status 422, its headers and the plain body.
- Criterion 5: status 200, only the headers `content-type: application/json` and `content-length`, and the body the issue gives as uncompressed UTF-8 JSON, with `<coverage>` in `radar_coverage`.

## What is read

- Request (criterion 1): exactly one. An absent method counts as GET. The address before `?` must be `https://api.met.no/weatherapi/nowcast/2.0/complete`. The query must hold exactly the pairs given, in any order, compared as raw text.
- Items: each item's `json`, counted over all outputs of `execute` in order. `execute` must not throw in criteria 2 to 5. Values are compared with `toStrictEqual`, so `0` and `8.4` must be numbers and `"ok"` a string. `source`, `pairedItem`, `latitude`, `longitude`, `altitude` and `updated_at` are not checked.
- `units` must be a plain object in every item that is read. "Holds no entry" and "holds no field" mean the key is absent. A key with the value `null`, `0` or `undefined` counts as present.
- The `radar_coverage` field sits at the top level of `json`, beside `time` and the values, with the exact text of `properties.meta.radar_coverage`.
- Criterion 2: each named field must hold the value given, and `units[field]` the unit given. For `none`, `units` has no key of that name. Other fields of item 1 are not checked.
- Criterion 4: "the other values of item 1" are the names R-OUT-07 gives the values in the first time step of the recording: `precipitation_rate`, `air_temperature`, `apparent_air_temperature`, `relative_humidity`, `ultraviolet_index_clear_sky`, `wind_from_direction`, `wind_speed`, `wind_speed_of_gust`, `next_1_hours_symbol_code` and `next_1_hours_precipitation_amount`. Item 2 must hold none of them except `precipitation_rate`. Items 3 to 23 must each hold `precipitation_rate` with the value of the recording's step of the same number, and `radar_coverage` `"ok"`.
- Criterion 6: the error thrown by `execute` must be a `NodeApiError` with `failure.cause` `configuration-invalid` and `message` exactly `The location is outside the area covered by Nowcast` (these steps are from ROA-21). `description` must be a string containing `Norway`, `Sweden`, `Finland` and `Denmark`.

## Step texts

All step files are loaded for every feature. The Background step and `MET answers with test/fixtures/....json`, `it is a GET to ...` and `its query parameters are exactly ..., in any order` come from ROA-11. `exactly one request is sent` comes from ROA-7. `the node outputs exactly 23 items` and `item 1 has time ... and item 23 has time ...` come from ROA-12. `the node runs`, `MET answers with test/fixtures/....txt`, `the item fails with an API error`, `the failure cause is ...` and `the message is ...` come from ROA-21. All other steps are defined in `nowcast.steps.mts`.
