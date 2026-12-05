# ROA-19 acceptance tests: sun and moon times in UTC and the moon phase

Files:

- `sun-moon-utc.feature` with `sun-moon-utc.steps.mts`: the scenarios of criteria 1 to 7, as the issue gives them, in that order. There are no unit tests.

## How the node is run

Everything `test/acceptance/ROA-11/README.md` and `test/acceptance/ROA-18/README.md` fix about finding, setting up and running the node still holds. The steps `the Sun and Moon resource with operation ... and Output Simplified` and `MET answers with the recorded response ... (status 200)` are those of ROA-18, and `the node runs for one input item` is that of ROA-11. So Latitude, Longitude, Date and Offset come from the query in the `.meta.json` of the recording, and a recorded answer has its recorded status and headers and a gzip body.

A described answer (criteria 3 and 5) is made as in ROA-18: status 200, only the headers `content-type: application/json` and `content-length`, and the uncompressed UTF-8 JSON body of the recording named, with the one value at the dotted path replaced. In criterion 3 `properties.sunrise.time` becomes the text of the scenario. In criterion 5 `properties.moonphase` becomes the object `{"value": 288.54}`. Parameters are taken from that recording's `.meta.json`, as for a recorded answer.

## What is read

- `execute` must not throw. Items are counted over all outputs, in order, and each item's `json` is read.
- "the X item" is the one item whose `event` is X. There must be exactly one. "it holds" reads the same item.
- `time` and `timeUtc` are compared with `toStrictEqual` to the exact strings given. So `timeUtc` is `YYYY-MM-DDTHH:MM:SSZ` with seconds and without fractions: `2026-12-04T08:22:00Z`, not `2026-12-04T08:22:00.000Z`.
- Criterion 6: there must be exactly 4 items, and row n of the table describes item n in output order. Every cell is checked.
- Criteria 4 and 5: there must be exactly 4 items, and each must hold `moonphase` as a JavaScript number equal to the value given. Sun items are not checked for `moonphase`.
- Criterion 7: there must be exactly 4 items, each with the key `timeUtc` holding a string. Each item's `json.source` must be a non-null object that is not an array, with `derived` `toStrictEqual` to `['timeUtc']` and `derivedNote` equal to `Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway.`. Other keys of `source` are not checked here.
- Fields not named are not checked.

## Step texts

All step files are loaded for every feature. `the "X" item holds time "..." unchanged`, `the "X" item holds time "..." and timeUtc "..."` and `it holds timeUtc "..."` also match steps of ROA-18 and ROA-12, so they are defined here with priority 1. No scenario of those issues uses these texts.
