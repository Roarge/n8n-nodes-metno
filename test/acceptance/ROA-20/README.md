# ROA-20 acceptance tests: Text Forecast Get

Files:

- `text-forecast.feature` with `text-forecast.steps.mts`: the scenarios of criteria 1 to 6, as the issue gives them.
- `forecast-type.test.mts`: criterion 1, Forecast Type offers exactly five options.
- `parameters.mts`: shared helper that reads which parameters are shown. It is not a test.

## How the node is found and run

Exactly as in `test/acceptance/ROA-11/README.md`, and everything that README fixes still holds. The step `the node runs for one input item` is the ROA-11 step, with its fake execution context and fake HTTP helpers.

## Parameters

Parameters are found by `displayName` among the top-level entries of `description.properties` that are shown, by the rules of the ROA-11 README. For each one set, exactly one parameter with that display name must be shown. They are set in this order:

| Display name | Set to | Notes |
|---|---|---|
| `Resource` | option named `Text Forecast` | the option's `value` is yours to choose |
| `Operation` | option named `Get` | |
| `Forecast Type` | option named `Land Overview`, `Coast`, `Sea`, `Sea in WMO Terms` or `Severe Weather Outlook` | `type: 'options'` with exactly these five option names |
| `Language` | option named `English` or `Norwegian` | set only for Coast and Sea |
| `Output` | option named `Simplified` | set only where the scenario says Output Simplified |
| `Include Geometry` | `true` | set only in "Include Geometry switched on" |

A parameter that is not set gets its `default`. Values not named here are yours to choose.

- `Language` is a top-level parameter of its own, `type: 'options'`, with a `name` different from that of Forecast Type. It offers options named `English` and `Norwegian`. It is shown when Forecast Type is Coast or Sea, and not shown for the other three types.
- `Include Geometry` is shown for Resource Text Forecast and Operation Get with Forecast Type at its default. It has `type: 'boolean'` and `default: false`.

## Answers

- Criterion 1: every request gets status 200, `content-type: application/json` and the uncompressed body `{"type":"FeatureCollection","features":[]}`. Only the request is checked. Exactly one request is sent. Its method is GET (an absent `method` counts as GET), its URL is built as in the ROA-11 README, the part before `?` must equal the address, and the query must be empty.
- Criteria 2, 3, 4 and 6: the request gets the recording named in the scenario, its recorded headers, the body gzip-compressed (`content-encoding: gzip`). Status 200.
- Criterion 5: status 200, `content-type: application/json`, and the uncompressed body of `tf-landoverview.json` with `"issuedBy": "MET"` added at the top level.

## What is read from the output

- Items are counted over all outputs of `execute`, in order. An error thrown by `execute` fails the output steps. Each item's `json` is read. `pairedItem` is not checked.
- The fields sit at the top level of `json`. Values are compared with `toStrictEqual`.
- "One per feature, in MET's order": item n holds every property of feature n with its value as sent.
- "Holds" means the key is present with that value. "Has no field" means the key is absent from `json`.
- `source` and any other field not named in a step may be present or absent.
- Geometry is compared with `toStrictEqual` to the feature's `geometry` in the recording, with no rounding.

## Step texts

All step files are loaded for every feature. The step `the node runs for one input item` comes from ROA-11. All other steps of `text-forecast.feature` are defined in `text-forecast.steps.mts`. The ROA-20 steps set Forecast Type, Language, Output and Include Geometry on the parameters that the ROA-11 runner builds, after it has set Resource and Operation.
