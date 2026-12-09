# ROA-100 acceptance tests: the change log entry of ROA-98 on when a CAP file is asked for again

Files:

- `changelog.feature` with `changelog.steps.mts`: criteria 1 and 2. The scenarios are the issue's, as written, each with a comment naming its criterion. Every step is defined in `changelog.steps.mts`.
- `before-change.test.mts`: criterion 3. One unit test for each scenario. Each checks the same phrases as its scenario and fails on the change log before the change.
- `checks.mts`: the reading of the change log and the checks both share. It is not a test file.

Only `CHANGELOG.md` changes. The tests need no file or exported name under `nodes/` or `credentials/`.

## How the change log is read

- The file is `CHANGELOG.md` at the top of the repository.
- A list item starts at a line beginning, after any indent, with `-`, `*` or `+` and a space, or digits, `.` and a space. It runs to the next such line, the next heading or the next blank line. Its lines are joined, backticks and `*` are removed, and every run of white space becomes one space.
- The entry is the list item containing `ROA-98`, in that letter case. Exactly one list item may contain it.
- A sentence ends with `. `, `? ` or `! `, or at the end of the entry, and `e.g.` does not end one. Phrases are compared in any letter case, as plain substrings, so `Date` also matches inside a longer word.

## What each criterion checks

- 1: no sentence of the entry contains `later of Expires`, and some sentence contains `receipt`, `Date` and `Expires`.
- 2: no sentence of the entry contains `asked for again at its Expires`, and some sentence contains `store`, `body` and `again`.
- 3: the two tests of `before-change.test.mts` make the same checks.

The steps beginning "it says that" and "it does not give" are left to review. They only check that the entry has been read. The tests also leave the first sentence of the entry, its place in the list and its references to review.

This entry passes every test here:

"- Weather Alert Get takes no product minimum. A CAP file whose body is in the store is returned from the store without a request, whatever its `Expires`. Only a CAP file whose body is not in the store, e.g. one that the limits of 20 bodies and 1 MB have removed, is asked for again, and not before its next allowed time, the later of the receipt time plus the time from its `Date` to its `Expires` and five minutes after the receipt (R-CA-03, R-CA-05, R-CA-12, R-CA-13, ROA-98)."
