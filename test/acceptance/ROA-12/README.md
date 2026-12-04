# ROA-12 acceptance tests: Simplified Forecast output

Files:

- `simplified.feature` with `simplified.steps.mts`: the scenarios of criteria 1 to 9, one each, in that order. There are no unit tests.

## How the node is run

The node is found, set up and run exactly as in `test/acceptance/ROA-11/README.md`, by the ROA-11 steps for `a MET Norway Weather API credential whose Contact is usable`, `MET answers with test/fixtures/...`, `the node runs for one input item` and `the node outputs exactly one item`. Everything that README fixes still holds. In addition:

- The Background step `Output set to Simplified` chooses the option named `Simplified` in the shown parameter with display name `Output`. The option's `value` is yours to choose. Detail, Latitude, Longitude and Altitude are set as in ROA-11. In criterion 7 Altitude is not set.
- In criteria 8 and 9, the request gets status 200, the header `content-type: application/json` and the body the issue gives as uncompressed UTF-8 JSON. The steps file holds both bodies.

## What is read from the output

- Items are counted over all outputs of `execute`, in order, from 1. An error thrown by `execute` fails the output steps. Each item's `json` is read. `pairedItem` is not checked.
- The value fields sit at the top level of `json`, beside `time`, `latitude`, `longitude`, `altitude`, `updated_at`, `units` and `source`. `units` must be a plain object in every item that is checked, and `{}` when no field has a unit.
- `source` is never compared. It may be present or absent.
- Values are compared with `toStrictEqual`, so a number stays a number and an array stays an array.
- Criterion 1 compares item 1 without `source` against the first `json` block in section 7 of `docs/specification.md`, also without `source`. Key order does not matter.
- In criterion 3, item 83 without `source` must hold exactly the six frame fields and the six values in the table. Its `units` must equal the units `meta.units` of the recording gives for those six names.
- In criterion 6, "value fields" means every key of `json` other than `time`, `latitude`, `longitude`, `altitude`, `updated_at`, `units` and `source`.
- "Absent" means the key is not in the object. A key whose value is `null`, `0` or `undefined` counts as present.

## Step texts

All step files are loaded for every feature. The steps above come from ROA-11. All other steps of `simplified.feature` are defined in `simplified.steps.mts`.
