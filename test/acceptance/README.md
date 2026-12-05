# Acceptance tests

Acceptance tests describe what an issue must deliver. They are written before the implementation, by someone other than the person who implements the issue.

## Where they live

Each issue has its own directory, named after the issue key: `test/acceptance/<issue-key>/`. An issue key is capital letters, a hyphen and a number, such as `ROA-12`. The implementation branch for that issue is `issue/<issue-key>-<slug>`, for example `issue/ROA-12-hourly-forecast`, and the tests live in `test/acceptance/ROA-12/`.

A directory can hold unit tests (`*.test.mts`), Gherkin feature files (`*.feature`) and the step definitions they need (`*.steps.mts`). Recorded responses they rely on go under `test/fixtures/`. The test runner picks all of them up without any registration.

A step's function gets the state, then one value for each top-level group of its pattern, then the data table or doc string if the step has one. A group inside another gives no value of its own, and the test run refuses a regular expression with a capturing group inside another.

The test author defines every step that the feature files use in the issue's own directory, as the step definitions of other issues' directories are not loaded for its tests, apart from those of a fixed set of older directories. A definition in the own directory wins over any other definition of the same text.

## How they are agreed

The test author opens a pull request with the tests. When the tests are agreed, the commit is tagged `tests/<issue-key>/v1`, for example `tests/ROA-12/v1`. A later agreed revision gets the next number: `v2`, `v3` and so on. The tag with the highest number is the version in force.

## Rules for the implementer

- Do not edit, add, rename or delete anything under `test/acceptance/<issue-key>/`. The files must stay exactly as the newest `tests/<issue-key>/v<n>` tag holds them. The pull request check fails otherwise.
- Make the tests pass by changing the code under `nodes/` and `credentials/`, and by adding your own unit tests (`*.test.mts`) elsewhere under `test/`. A pull request adds or changes no feature file (`*.feature`) or step file (`*.steps.*`) outside `test/acceptance/<issue-key>/`, and nothing under `features/`.
- If you believe an acceptance test is wrong, say so in the summary you hand over with your work, which goes into the pull request description, and explain why. Do not change the test. The test author and the owner decide, and a corrected version is tagged as the next `v<n>`.
