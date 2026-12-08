# ROA-92 acceptance tests: the port and the dot at the end of a Contact's host in the README

Files:

- `readme.feature` with `readme.steps.mts`: criteria 1 and 2. The scenarios are the issue's, as written, each with a comment naming its criterion. Every step is defined in `readme.steps.mts`.
- `before-change.test.mts`: criterion 3. One unit test for each scenario. Each checks the same things as its scenario and fails on the README before the change. The tests of ROA-36, ROA-84, ROA-88, ROA-90 and ROA-91 cover the rest of criterion 3. They must still pass.
- `checks.mts`: the checks both share. It is not a test file. It reads and splits `README.md` with `test/acceptance/ROA-84/checks.mts` and finds the part on the credential with `test/acceptance/ROA-90/checks.mts`.

Only `README.md` changes. The tests need no file or exported name under `nodes/` or `credentials/`.

## How the README is read

As ROA-84 and ROA-91 read it: blockquote marks, backticks and `*` are removed. A heading, a list item and a paragraph are blocks. A sentence ends with `. `, `? ` or `! `, or at the end of the block, and `e.g.` does not end one. Sentences of list items count as sentences. Phrases are compared in any letter case, as plain substrings. The part on the credential is every section whose heading contains `Contact`, up to the next heading of the same or a higher level.

## What each criterion checks

- 1: no sentence or list item holds `not followed by a port`. A sentence or list item holds all of `port`, `digits` and `nothing`. A sentence or list item holds `email address`, `host`, and `:` or `colon`, as the item on the characters of an email address's host does now.
- 2: no sentence or list item holds `before these checks`. A sentence holds both `one dot at the end` and `host`. A sentence holds both `example contacts` and `whole Contact`. The part holds `ops@team.org.`.

The other lines of the scenarios are left to review.

## A change that passes

With these two edits, and nothing else, every test here and those of ROA-36, ROA-84, ROA-88, ROA-90 and ROA-91 pass. The list keeps its lower-case form, so the item stays one sentence with no `. ` in it, and the README stays free of semicolons.

- The item "has a web address whose host has white space, a `\`, a `:` that is not followed by a port, a `[` or a `]`," becomes "has a web address whose host has white space, a `\`, a `[`, a `]` or a `:` with anything but digits after it, such as `https://team.org:abc`, since only a `:` at the end of the host with digits or nothing after it, the port, is left out of the host, so `https://team.org:8080` and `https://team.org:` are accepted,".
- The sentences "MET's example contacts and the generic client names are refused in any letter case, and so are `MyTestApp` and `mozilla`. One dot at the end of a host is dropped before these checks, so `ops@team.org.` is accepted." become "MET's example contacts are compared with the whole Contact as written, in any letter case, so a dot at the end does not make one of them. The generic client names are refused in any letter case, and so are `MyTestApp` and `mozilla`. One dot at the end of a host is dropped before the checks of the host, the check of reserved hosts among them, so `ops@team.org.` is accepted and `ops@example.com.` is refused."
