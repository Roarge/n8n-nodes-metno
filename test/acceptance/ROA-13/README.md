# ROA-13 acceptance tests: the source block on every item

Files:

- `source.feature` with `source.steps.mts`: the scenarios of criteria 1 to 4, one each, in that order. There are no unit tests.

## How the node is run

Everything `test/acceptance/ROA-11/README.md` fixes about finding, setting up and running the node still holds: the fake execution context, the HTTP helpers, `getWorkflowStaticData` returning an empty object at the start, and how items are counted. Output `Simplified` is chosen as in `test/acceptance/ROA-12/README.md`. Raw (criterion 2) uses the ROA-11 step.

## The clock

- "the clock reads T when the response is received": until the fake HTTP helper answers the request, the clock is the real one. The moment the helper builds its answer, `Date` is replaced by vitest's fake `Date` set to T, and it stays at T for the rest of the run. Timers and `performance` are not faked.
- So `fetchedAt` must be read from `Date` (`Date.now()` or `new Date()`) after the response has arrived. A time taken before the request, or from the `Date` header, fails.

## Answers

- Criteria 1 to 3: the recording with the status and headers of its `.meta.json`, gzip-compressed as in ROA-11. Header names are lower case.
- Criterion 4: status 200, the headers `content-type: application/json` and `date: Thu, 03 Dec 2026 21:18:28 GMT` and no other (no `content-length`, `content-encoding`, `expires` or `last-modified`), and the bytes of `lf-compact-bergen.json` uncompressed.
- The step `MET answers with the response described above` is also defined in ROA-12. It is defined again here with priority 1, and gives ROA-12's scenarios the same answers ROA-12 gives.

## What is read from the output

- `execute` must not throw. Items are counted over all outputs, in order. Each item's `json.source` must be a non-null object that is not an array.
- "exactly these fields" (criteria 1 and 2): the keys of `source` are exactly `fetchedAt`, `revalidatedAt`, `expires`, `lastModified`, `fromStore`, `product`, `attribution` and `licenceUrl`, in any order. A key with the value `undefined` counts as present, so it fails.
- `fetchedAt` must be a string matching `YYYY-MM-DDTHH:MM:SS` with optional fractions of a second and a final `Z`, and `Date.parse` of it must equal the instant given.
- Every other value is compared with `toStrictEqual`: `null` is `null`, `false` is `false`, and `expires` and `lastModified` are exact strings without fractions, such as `2026-12-03T21:48:52Z`.
- "holds derived or derivedNote" means the key is in `source`, whatever its value.
- Criteria 3 and 4 check every output item. Criterion 3 also requires exactly 84 items, criterion 1 exactly 83 and criterion 2 exactly one. Criterion 4 requires at least one.
