# ROA-22 acceptance tests: documentation redirects, HTML, unreadable bodies and 203

Files:

- `redirects.feature` with `redirects.steps.mts`: the scenarios of criteria 1 to 7, in that order, as the issue gives them. Criterion 5 has two scenarios: the HTML 200 and the HTML 503. There are no unit tests.

## How the node is run

- Everything `test/acceptance/ROA-11/README.md` fixes about finding, setting up and running the node still holds. The Background uses the ROA-11 steps: Forecast Get, Detail Compact, Output Raw, Latitude 60.3913, Longitude 5.3221, Altitude 12, one input item.
- `the node runs` is the shared runner (ROA-11, ROA-21, ROA-67). Continue On Fail is off and the real clock is used, so the error must be thrown by `execute`.
- Every call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request and is answered by its position in the order sent. The fake helper never follows a redirect itself, whatever the options. It always resolves to `{ statusCode, statusMessage: '', headers, body }` with lower-case header names and `body` a `Buffer`, as in ROA-8 and ROA-11. So following a redirect means calling the helper again with the `Location` URL.

## Answers

- Criterion 1: `lf-unknown-endpoint.body` (empty) with the status and headers of `lf-unknown-endpoint.meta.json`: 302, `location`, `content-length: 0`, no `content-type`.
- Criteria 2, 3 and 4: status 302, headers `location` and `content-length: 0` only, empty body.
- Criterion 3: request 2 gets `lf-compact-bergen.json` with its recorded headers, gzip-compressed (`content-encoding: gzip`).
- Criterion 4: request k (from 1) gets `Location` `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=60.3913&lon=5.3221&altitude=12&step=k`.
- Criterion 5: headers `content-type: text/html; charset=utf-8` and `content-length`, plain body.
- Criterion 6: the first 4096 bytes of `lf-compact-bergen.json`, plain (no `content-encoding`), with `content-type: application/json`.
- Criterion 7: `lf-compact-bergen.json` with all its recorded headers, gzip-compressed, but status 203.

## What is read

- The URL of a request is read as in ROA-11 (`url`, joined with `baseURL` if relative, then `qs`). Criterion 3: the second URL must equal `https://api.met.no/weatherapi/locationforecast/2.0/compact?altitude=12&lat=60.3913&lon=5.3221` exactly, so the `Location` is requested as given. Criterion 4: requests 2, 3 and 4 go to the `Location` with `step=1`, `2` and `3`. All followed requests are GET (an absent method counts as GET).
- "input error": the thrown error is a `NodeOperationError` that is not a `NodeApiError` (step of ROA-18). "API error": a `NodeApiError` (ROA-21).
- "the failure cause is X": `error.failure.cause === X`, on the input error as on the API error.
- "the message is": `error.message` equals the text exactly.
- "the description advises updating the package": `error.description` is a non-empty string. The wording is checked by review.
- Output: items are counted over all outputs. Exactly one item. `json.data` is `toStrictEqual` to `JSON.parse` of `lf-compact-bergen.json`. Criterion 7: `json.source.warning` is exactly `MET Norway marks this product version as deprecated or in beta.`

## Step texts

The step texts of `redirects.feature` that are new are defined in `redirects.steps.mts`. Two texts also match ROA-21 steps that require an API error and are defined here with priority 1: `the failure cause is configuration-invalid` (unchanged behaviour outside these scenarios) and `the message is` with the R-ER-08 text.
