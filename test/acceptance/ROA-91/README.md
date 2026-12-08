# ROA-91 acceptance tests: README passages on refused contacts, request spacing and the terms

Files:

- `readme.feature` with `readme.steps.mts`: criteria 1 to 4. The scenarios are the issue's, as written, each with a comment naming its criterion. Every step is defined in `readme.steps.mts`.
- `before-change.test.mts`: criterion 5. One unit test for each scenario. Each checks the same things as its scenario and fails on the README before the change. The tests of ROA-36, ROA-84, ROA-88 and ROA-90 cover the rest of criterion 5. They must still pass.
- `checks.mts`: the checks both share. It is not a test file. It reads and splits `README.md` with `test/acceptance/ROA-84/checks.mts` and reuses checks of `test/acceptance/ROA-90/checks.mts`.

Only `README.md` changes. The tests need no file or exported name under `nodes/` or `credentials/`.

## How the README is read

As ROA-84 reads it: blockquote marks, backticks and `*` are removed. A heading, a list item (a line starting with `-`, `*`, `+` or `1.`, nested items included) and a paragraph are blocks. A sentence ends with `. `, `? ` or `! `, or at the end of the block, and `e.g.` does not end one. Phrases are compared in any letter case, as plain substrings, unless this file says otherwise.

Parts, each running to the next heading of the same or a higher level:

- the part on the credential: every section whose heading contains `Contact`.
- the part on the terms: every section whose heading contains `Terms of service`.
- the part on what the node does: the section whose heading contains `What the node does on your behalf`, its subsections included.

The list of refused contacts: the part on the credential must have exactly one paragraph whose text, as read above, begins with `What the node refuses` (any letter case). The list is the run of list items that comes straight after that paragraph, and it must have at least one item.

## What each criterion checks

- 1, in the part on the credential: it contains `The Contact in the MET Norway Weather API credential cannot be used` in that letter case, and `Enter an email address or a web address where MET Norway can reach whoever runs this n8n instance.` with its full stop. It contains `any letter case`. A sentence or list item holds `is empty`, one holds `one @`, one holds `before the @`, one holds `no host`, one holds both `host` and `space`, and one holds both `begins with a dot` and `two dots in a row`. The ROA-90 checks still pass: every form it lists (`200 characters` to `.localhost`, `subdomains` among them) is in the part, and a sentence or list item has both `host` and `dot`.
- 2: either every item begins with an upper-case letter and ends with `.`, or every item begins with a lower-case letter, is one sentence as read above, and every item but the last does not end with `.`. The last item of the lower-case form may end with `.` or not. Take care that a lower-case item holds no `. `, `? ` or `! `: written as `` `/`, `?` and `#` `` it reads as `/, ? and #` and so as two sentences. Write `` `?`, `` instead, or use the upper-case form.
- 3, in the part on the terms: no sentence contains `you must read and accept them`. A paragraph (not a list item) that does not hold the quotation of R-DOC-02 contains `authority`. The ROA-90 checks of the link to `https://api.met.no/doc/TermsOfService` and of the quotation, character for character, still pass.
- 4: no sentence of the whole README has both `200 ms` and `requests of one execution`. A paragraph or list item of the part on what the node does has `200 ms`, `one run` and `loop`, and one has `one execution` and `loop`. As in ROA-90, every paragraph or list item of the README with `200 ms` has `one execution` and `same time`, the part contains `same time`, `20 requests a second` (or `per second`) and `installations`. So the item that gives the 200 ms keeps all of `200 ms`, `one run`, `loop`, `one execution` and `same time`.

The other lines of the scenarios are left to review. A README with these changes passes every test here and those of ROA-36, ROA-84, ROA-88 and ROA-90:

- the terms: "you must read and accept them before you use it, as the terms themselves say" replaced by "they must be read, understood and accepted by a human in authority before the node is used".
- the limits: "The node sends the requests of one execution one at a time, at least 200 ms apart." replaced by "A node sends the requests of one run one at a time, at least 200 ms apart. Within one execution, two MET Norway Weather nodes each keep their own spacing, and so does each run of a node that runs several times, such as a node inside a loop, so nothing holds the requests of one run 200 ms from those of another."
- the list of refused contacts: items in lower case with no full stop but on the last, with items for the empty Contact, the email address with more than one @ or nothing before the @, no host, the characters a host does not have (white space among them), and a host that begins with a dot or has two dots in a row, and after the list a paragraph that names the cases compared in any letter case and gives the message and description of the error.
