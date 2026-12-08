# ROA-84 acceptance tests: descriptions and README lines that misstate what the node does

Files:

- `descriptions.feature`: criteria 1 to 3. `readme.feature`: criteria 4 to 8. Both use `wording.steps.mts`, which defines every step. Each scenario has a comment naming its criterion. The scenarios are the issue's, as written. Criterion 2 has one more scenario, `The Risk Matrix Colour description of the MET Norway Weather node gives an example`, for the issue's line that this description also contains `e.g.`.
- `before-change.test.mts`: criterion 9. One unit test for each scenario of criteria 1 to 8 and for each outline row (the e.g. scenario is folded into the Weather Alert row). They check the same things as the scenarios, and all fail before the change. The existing ROA-35 and ROA-36 tests guard the rest of criterion 9.
- `checks.mts`: the checks shared by both. It is not a test file. It uses `test/acceptance/ROA-35/harness.mts` and `test/acceptance/ROA-11/package-loader.mts`.

The tests need no new file or exported name under `nodes/` or `credentials/`. Only description texts and `README.md` change.

## What is read

- Nodes are found by display name in `package.json` `n8n.nodes`, as ROA-35 does: `MET Norway Weather` and `MET Norway Weather Alert Trigger`.
- Criterion 1: the description of the one top-level parameter with display name `Output` on the MET Norway Weather node. There must be exactly one.
- Criteria 2 and 3: the one shown parameter with that display name, found the way ROA-35 finds parameters (Resource and Operation chosen by option name). On the trigger, nothing is set.
- Criterion 2, options: type `options`, and the options are exactly `Any` `''`, `Yellow` `'yellow'`, `Orange` `'orange'` and `Red` `'red'`, compared by `name` and `value` in any order. The `default` is `''`.
- Phrases are compared in any letter case, as plain substrings, except in criterion 3, where the letter case is as given.

## How texts are split

- A sentence ends with `. `, `? ` or `! `, or at the end of the text. `e.g.` (any letter case) does not end one. White space runs count as one space.
- README: blockquote marks, backticks and `*` are removed. A heading line (`#`) is a block. A line starting with `-`, `*`, `+` or `1.` starts a list item. Other lines join the block above until a blank line. Nested list items are blocks of their own.
- A README section is the blocks after a heading that contains the phrase (any letter case), up to the next heading of the same or a higher level. These headings must stay: `Contact` (the part on the credential), `Empty results` (both sections), `sun events` and `alert trigger`.

## What each criterion checks

- 1: no sentence holds both `Subseasonal` and `coming from`. Some sentence holds `wind` and `coming from`, and the description holds `Forecast` and `Nowcast`. It holds `e.g.`, `coming from`, `radar`, `moving towards`.
- 2: no `Leave empty`, has `Any`, and on the MET Norway Weather node `e.g.`.
- 3: has `+HH:MM` and `-HH:MM`, no `hh:mm`, has `e.g.`, all in the letter case given.
- 4, whole README: some paragraph or list item holds `Requests to MET Norway are paused until <time>`, and some holds `MET Norway allows this request again at <time>`. Each message is matched in exact letter case, followed by a space and then `<time>` or a time such as `2026-12-08T10:15:00Z`. No paragraph or list item holds both `429` and `allows this request again`. At least one paragraph or list item that holds either message also holds `UTC` and either `YYYY-MM-DDTHH:MM:SSZ` or a time of that form.
- 5: in the `Empty results` sections, some sentence holds `no items`, `features` or `time steps`, `Simplified` and `Selected Fields`, and some sentence holds `Raw` and `one item`. In the whole README, every sentence that holds `no items` and `features`, `time steps` or `alert` also holds `Simplified` and `Selected Fields`.
- 6: the sun events example still has a sentence with `four items`. Every sentence of the whole README with `four items` has `Simplified`. The example has a sentence with `Raw` and `one item`.
- 7: the part on the credential holds `host` and `dot`, and one of its sentences or list items holds both.
- 8: the trigger example holds `poll` and `workflow`, holds `one item for each new` or `one item per new`, and does not hold `starts the workflow as one item`.

The issue's example texts and a README with those changes pass every test here and those of ROA-35 and ROA-36. The other lines of the scenarios are left to review.
