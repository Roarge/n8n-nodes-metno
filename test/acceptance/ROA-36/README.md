# ROA-36 acceptance tests: the README for users of the package

Files:

- `readme.feature` with `readme.steps.mts`: the scenarios of criteria 1 to 7, as the issue writes them, each with a comment naming its criterion. Every step is defined in `readme.steps.mts`.

The criteria are checked by review. The steps only check that `README.md` at the top of the repository holds the names, numbers and texts listed below. Passing them does not mean review will pass.

## How the README is read

- The whole of `README.md` is read. The When steps do not pick out a part, so where a text stands is left to review.
- Before matching, blockquote marks (`>` at the start of a line) are removed and every run of white space, line breaks included, becomes one space. Backticks and bold marks around a text do not matter, as long as they do not split it.
- A string is matched as written, letter case included. A pattern marked (i) ignores letter case. `\b` is a word boundary.
- A link is a Markdown link `[text](url)`, a reference `[text]: url`, `<url>`, `href="url"`, or a bare `http(s)://` URL.
- Write numbers in digits, as the issue does: `5 minutes` or `5-minute`, not `five minutes`.

## What each step needs

1. `Contact`; (i) `block`; (i) `email address` or `e-mail address`; (i) `web address`; (i) `repository`; (i) `non-personal`; (i) `200 characters`; (i) `control characters`; `MyTestApp`; (i) the words `mozilla`, `okhttp`, `dalvik`, `fhttp`, `java`; `example.com`; `localhost` not preceded by a dot, a letter, a digit or `_`; `.example`, `.test`, `.invalid`, `.localhost`; (i) `log`, `logs`, `logged` or `logging`; `IP address`; (i) `coordinates`.
2. A link to exactly `https://api.met.no/doc/TermsOfService`, and the quotation exactly as the scenario gives it, ending with its full stop. It may wrap over lines or stand in a blockquote.
3. First scenario: (i) `static data`; `source.fromStore`; `Expires`; (i) `5 minutes`, `30 minutes`, `3 hours`, `10 minutes` and `60 seconds`, each also as `5-minute` and so on, singular or plural; `Nordic`; `Get Many`; `Get Examples`; `CAP`; `429`, `502`, `503`, `504`, `403`; (i) `512 kB` or `512kB`; (i) `20`, then up to two words, then `bodies` or `responses`; `1 MB` or `1MB`; (i) `200`, then up to two words, then `requests`, `URLs` or `addresses`; `MET Norway allows this request again at` and `Requests to MET Norway are paused until`, followed by `<time>` or an example time.
   Second scenario: (i) `two`, then up to three words, then `nodes`; (i) `manual run(s)` or `manual execution(s)`; (i) `confirmed`; (i) `static data`; `Nordic`; `3 hours` and `30 minutes` as above; `Denmark`, `Faroe Islands`, `Iceland`, `Svalbard`, `Karelia`; (i) `20 requests a second` or `20 requests per second`; (i) `installation` or `installations`.
4. `Data from MET Norway`; a link whose URL contains `nlod` (i) and `2.0`; a link whose URL contains `creativecommons.org/licenses/by/4.0` (i); `source.attribution`; `source.licenceUrl`; `timeUtc`; `Sun and Moon`; `snapped`; `Ocean Forecast`; (i) `derived`; `source.derived`; (i) `not the responsibility of MET Norway`.
5. With commas, `*` and `_` left out, one sentence matches (i) `not made by or endorsed by MET Norway Yr or NRK`. No sentence says (i) `made`, `endorsed`, `built`, `maintained`, `published`, `supported`, `approved` or `certified`, then `by`, then `MET Norway`, `Yr`, `NRK` or `Norwegian Meteorological Institute`, unless it holds the word `not`. No sentence says (i) `official node`, `official package` or `official integration`, with or without `MET Norway`, `Yr` or `NRK` before the last word.
6. (i) `on the hour`; (i) a word starting with `random`; `Retry On Fail`; `MET Norway Weather Alert Trigger`; (i) `10 minutes` as above; (i) a word starting with `poll`; (i) a word starting with `filter`; (i) `costly`.
7. `Forecast`; `MET Norway Weather Alert Trigger`; `Sun and Moon`; `Get Sun Events`; `Latitude`; `Longitude`; `Always Output Data`.
