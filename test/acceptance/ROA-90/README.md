# ROA-90 acceptance tests: README passages on the terms, the Contact and the spacing of requests

Files:

- `readme.feature` with `readme.steps.mts`: criteria 1 to 4. The scenarios are the issue's, as written, each with a comment naming its criterion. Every step is defined in `readme.steps.mts`.
- `before-change.test.mts`: criterion 5. One unit test for each scenario. Each checks the same things as its scenario and fails on the README before the change. The tests of ROA-36, ROA-84 and ROA-88 cover the rest of criterion 5. They must still pass.
- `checks.mts`: the checks both share. It is not a test file. It reads and splits `README.md` with `test/acceptance/ROA-84/checks.mts`.

Only `README.md` changes. The tests need no file or exported name under `nodes/` or `credentials/`.

## How the README is read

As ROA-84 reads it: blockquote marks, backticks and `*` are removed. A heading, a list item (a line starting with `-`, `*`, `+` or `1.`) and a paragraph are blocks. A sentence ends with `. `, `? ` or `! `, or at the end of the block, and `e.g.` does not end one. Phrases are compared in any letter case, as plain substrings, unless this file says otherwise.

Parts, each running to the next heading of the same or a higher level:

- the part on the terms: every section whose heading contains `Terms of service`.
- the part on the credential: every section whose heading contains `Contact`.
- the part on what the node does: the section whose heading contains `What the node does on your behalf`, its subsections included.

## What each criterion checks

- 1, in the part on the terms: it holds the quotation of R-DOC-02 character for character, in the letter case given and with its full stop. It does not contain `accept them when you use`. It contains `HTTP Request`. Some sentence has both `other means` and `store`. A block of the part links to exactly `https://api.met.no/doc/TermsOfService`, the URL standing after a space, `(`, `<` or `"` and followed by a space, `)`, `>`, `"` or the end of the block. In the whole README, no sentence has both `use the node` and `other means`.
- 2, in the part on the credential: it contains `logs`, `IP address` and `coordinates`, and some sentence has all three. It contains `User-Agent`. No sentence has both `logs` and `reach`.
- 3: a paragraph or list item of the part on what the node does has both `200 ms` and `one execution`, and one has `same time`. In the whole README, every paragraph or list item with `200 ms` has `one execution` and `same time`. The part contains `20 requests a second` or `20 requests per second`, and `installations`.
- 4: no line of the file `README.md` holds `;`, code included. The part on the credential still contains each of: `200 characters`, `control characters`, `host`, `dot`, `acmeweathersite.com`, `support@acmeweathersite.com`, `github.com/acmeweatherapp`, `MyTestApp`, `mozilla`, `okhttp`, `dalvik`, `fhttp`, `java`, `example.com`, `example.net`, `example.org`, `subdomains`, `localhost`, `.example`, `.test`, `.invalid`, `.localhost`. Some sentence or list item of it has both `host` and `dot`.

The other lines of the scenarios are left to review. A README with these changes passes every test here and those of ROA-36, ROA-84 and ROA-88:

- the terms: "you must read and accept them before you use it, as the terms themselves say", and the last sentence replaced by "A request sent to MET Norway by other means, such as n8n's HTTP Request node, goes through none of the node's store, minimum intervals, pauses or spacing of requests, and MET's terms apply to it as well.".
- the Contact: "This is how MET can reach you. MET also logs the IP address of your n8n server and the coordinates you request.".
- the limits: "The node sends the requests of one execution one at a time, at least 200 ms apart. Executions of the node that run at the same time each keep their own spacing, so their requests are not spaced from each other.".
- the list of refused contacts: each `;` replaced by `.`.
