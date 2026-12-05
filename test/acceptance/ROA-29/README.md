# ROA-29 acceptance tests: Tide Get

Files:

- `tide.feature` with `tide.steps.mts`: the scenarios of criteria 1 to 8, in that order, as the issue gives them. Criteria 1 and 7 are Scenario Outlines with four and three examples. There are no unit tests.

## How the node is run

The node is found, set up and run by the ROA-11 step `the node runs for one input item`, as `test/acceptance/ROA-11/README.md` describes: the fake execution context with Continue On Fail off, the HTTP helpers that record each request, how the URL and query are read and how items are counted. Everything that README fixes still holds. In addition:

- `Resource` gets the option named `Tide`, and `Operation` the option named `Get` among the Operation parameters shown for it. Option values are yours to choose.
- Exactly one parameter with display name `Harbour` must be shown for Tide Get. It gets the text of the scenario exactly as typed, spaces and capitals included (`" Bodø "` gives ` Bodø `), set on the item after Resource, Operation and Output.
- In criteria 3 to 8 exactly one parameter with display name `Output` must be shown, and it gets the option named `Simplified`. In criteria 1 and 2 Output is not set.
- Criterion 1 gives no answer from MET. Its request gets 404 with an empty body, and only the request is checked.
- A recording is served with the status and headers of its `.meta.json` (lower-case names), with `content-length` set to the body length. The tidalwater bodies are plain, with no `content-encoding`. The 400 of criterion 2 has `content-type: text/plain;charset=UTF-8` and `x-errorclass: Parameter`.
- A described answer (criteria 5, 7 and 8) has status 200 and only the headers `content-type: text/plain;charset=UTF-8` and `content-length`. Its body is UTF-8 text made from the lines of `tw-harbor-oslo.txt`, which are split and joined on `\n`. Criterion 5: lines 1 to 11, then `\n` and the cut-off line, with no line feed after it. Criterion 7: the whole body, ending with a line feed as recorded, with line 9 removed, or with `TOTAL` in line 9 replaced by `SUM`, or with the text `100p` deleted from line 9 (the spaces around it stay). Criterion 8: lines 1 to 9, each followed by `\n`.

## What is read

- Request (criterion 1): exactly one. An absent method counts as GET. The address before `?` must be `https://api.met.no/weatherapi/tidalwater/1.1/`, trailing slash included. The query, split on `&`, must be exactly the one pair given, compared as raw text: upper-case percent escapes of the UTF-8 bytes, so `bod%C3%B8` and `ny-%C3%A5lesund`. An entry of `options.qs` is encoded by the test with `encodeURIComponent`, so `qs: { harbor: 'bodø' }` gives `harbor=bod%C3%B8`.
- Items: each item's `json`, counted over all outputs of `execute` in order. `execute` must not throw in criteria 3 to 6. Values are compared with `toStrictEqual`. `pairedItem` and fields not named are not checked.
- `time` and `lastUpdated` are text of exactly the form `2026-12-03T00:10:00Z`: zero-padded, seconds included, no fraction of a second, ending in `Z`.
- The numeric fields are `surge`, `tide`, `total`, `surgePercentile0`, `surgePercentile25`, `surgePercentile50`, `surgePercentile75` and `surgePercentile100`, each at the top level of `json` and a JavaScript number, so `0.40` gives `0.4`.
- Criterion 3: item n has the `time` of the n-th data row after the column heading line, and all 721 items have the eight numeric fields as finite numbers.
- Criterion 4: exactly one item has that `time`, and its `total` must satisfy `Object.is(total, 0)`.
- Criterion 5: exactly two items, in that order.
- Criterion 6: on every item, `harbour` is `"OSLO"`, `lastUpdated` is `"2026-12-03T21:03:00Z"`, and `units` is an object with exactly the eight keys of the scenario, each `"m"`.
- Criterion 2: `execute` must throw a `NodeApiError` whose `description` is a string containing each of the 35 names from the second line of the body, as JavaScript text decoded from UTF-8 (`bodø`, not `bod%C3%B8` and not `bodÃ¸`). The description must not contain the Latin-1 misreading of `bodø`, `ny-ålesund` or `tromsø`. The message and failure cause are not checked here.
- Criteria 7 and 8: `execute` must throw a `NodeApiError` with `failure.cause` `temporarily-unavailable` (pass it with the `failure` option, as ROA-21 does) and `message` exactly `MET Norway sent a response that could not be read`. No item may be output.

## Step texts

All step files are loaded for every feature. Steps from other issues used here: `the node runs for one input item` (ROA-11); `it sends one GET request to ...` and `the query holds exactly ...` (ROA-18); `the item fails with an API error` and `the message is ...` (ROA-21); `the failure cause is "..."` and `no items are output` (ROA-23). All other steps are defined in `tide.steps.mts`. The three steps `every item holds harbour ...`, `every item holds lastUpdated ...` and `every item holds units {...}` also match the general `every item holds ...` of ROA-18. They are defined here with priority 1, and match only this feature's texts.
