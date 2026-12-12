# ROA-116 acceptance tests: the alert trigger's County description gives its example with "e.g."

Files:

- `county.feature` with `county.steps.mts`: the scenario of criterion 1, as the issue gives it. Every step is defined in `county.steps.mts`.
- `before-change.test.mts`: criterion 2. One unit test that reads the trigger's County description as the scenario does and expects the same text.
- `harness.mts`: reads the description. It is not a test file.

The tests rely on no new file or exported name under `nodes/`.

## What is read

- The trigger is found with `loadAlertTrigger` of `test/acceptance/ROA-33/trigger-loader.mts`: the one node listed in `n8n.nodes` of `package.json` whose description has display name `MET Norway Weather Alert Trigger`. No request is sent and no poll runs.
- In its `description.properties`, exactly one parameter has display name `County`, at the top level or inside a `collection` or `fixedCollection`. Its `description` must equal, exactly (`toBe`):
  `The county code, one or two digits, e.g. 3 or 46. One digit is sent with a leading zero, so 3 goes out as 03. A county code MET does not know gives no alerts rather than a refusal.`

## Criterion 2

The acceptance tests of earlier issues, ROA-108 included, are their own files and run unchanged.

The placeholder `e.g. 46`, the error message `County must be one or two digits, such as 3 or 46, for one county` and the trigger's other descriptions are out of scope and not read.
