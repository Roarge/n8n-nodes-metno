# ROA-88 acceptance tests: README passages on empty results, sun events and the store's limits

Files:

- `readme.feature` with `readme.steps.mts`: criteria 1 to 3. The scenarios are the issue's, as written, each with a comment naming its criterion. Every step is defined in `readme.steps.mts`.
- `before-change.test.mts`: criterion 4. One unit test for each scenario. Each checks the same things as its scenario and fails on the README before the change. The tests of ROA-36 and ROA-84 cover the rest of criterion 4.
- `checks.mts`: the checks both share. It is not a test file. It reads and splits `README.md` with `test/acceptance/ROA-84/checks.mts`.

Only `README.md` changes. The tests need no file or exported name under `nodes/` or `credentials/`.

## How the README is read

As ROA-84 reads it: blockquote marks, backticks and `*` are removed. A heading, a list item (a line starting with `-`, `*`, `+` or `1.`) and a paragraph are blocks. A sentence ends with `. `, `? ` or `! `, or at the end of the block, and `e.g.` does not end one. Phrases are compared in any letter case, as plain substrings.

Parts, each running to the next heading of the same or a higher level:

- the part on empty results: every section whose heading contains `Empty results`;
- the example for sun events: the section whose heading contains `sun events`;
- the part on what the node does: the section whose heading contains `What the node does on your behalf`, its subsections included.

## What each criterion checks

- 1, in the part on empty results: it contains `Ocean Forecast`, `There is no ocean forecast for this location`, `Simplified` and `Selected Fields`. Some sentence has `Raw` and `one item`. Some sentence or list item has both `Ocean Forecast` and `There is no ocean forecast for this location`. In the whole README, every sentence with `no items` and `features`, `time steps` or `alert` has both `Simplified` and `Selected Fields`.
- 2, in the sun events example: some sentence has `four items`, `Simplified` and `Selected Fields`. Some sentence has `Raw` and `one item`. In the whole README, every sentence with `four items` has both `Simplified` and `Selected Fields`.
- 3: a paragraph or list item of the part on what the node does has `MET Norway allows this request again at` followed by a space and `<time>` (or a time such as `2026-12-08T10:15:00Z`), and also `512 kB`, `20 bodies` and `1 MB`. In the whole README, there is at least one paragraph or list item with `allows this request again`, and each one has `512 kB`, `20 bodies` and `1 MB` and does not have `store limits`. So do not add the message to another paragraph or list item without those three. The part contains `200`, `timing` and `again`, and some sentence or list item of it has all three. No paragraph or list item of the README has both `429` and `allows this request again`.

The other lines of the scenarios are left to review. The issue's example texts, with an Ocean Forecast list item in "Empty results and stored data" and a list item in "Limits of the store and of the rules" on the limit of 200 URLs, pass every test here and those of ROA-36 and ROA-84.
