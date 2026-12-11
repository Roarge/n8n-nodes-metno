# ROA-108 acceptance tests: County description gives its example with "e.g."

Files:

- `county.feature` with `county.steps.mts`: the scenario of criterion 1, as the issue gives it. Every step is defined in `county.steps.mts`.
- `before-change.test.mts`: criterion 2. One unit test that reads the County description as the scenario does and expects the same text.

The tests rely on no new file or exported name under `nodes/`.

## What is read

- The node is found as in `test/acceptance/ROA-11/README.md`, through `parameterDescription` of `test/acceptance/ROA-71/harness.mts`: Resource `Weather Alert` and Operation `Get Many` are set by name, and the one parameter with display name `County` shown for them, at the top level or in a shown collection, is read. No request is sent.
- Its `description` must equal, exactly (`toBe`):
  `The county code, one or two digits, e.g. 3 or 46. One digit is sent with a leading zero, so 3 goes out as 03. A county code MET does not know gives no alerts rather than a refusal.`

## Criterion 2

The acceptance tests of ROA-15, ROA-35 and ROA-84, and of ROA-71 at `tests/ROA-71/v2`, are their own files and run unchanged.

The County parameter of the MET Norway Weather Alert Trigger and the placeholder `e.g. 46` are out of scope and not read.
