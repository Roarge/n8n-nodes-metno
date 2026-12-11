# ROA-68 acceptance tests: Weather Alert answers handled as the other resources do

Files:

- `errors.feature` with `errors.steps.mts`: the scenarios of criteria 1 to 6, in that order, as the issue gives them. Criterion 1 is one Scenario Outline with the issue's seven rows. Criterion 2 has two scenarios. The Background stands for the issue's common setting: Weather Alert Get Many, Language `en`, Geographic Domain `marine`, Output Simplified and a usable credential.
- `before-change.test.mts`: criterion 7. One unit test runs the answers of criteria 1 to 6 through the node again, checks that each is the answer to the Weather Alert request (`https://api.met.no/weatherapi/metalerts/2.0/current.json` with exactly `lang=en`, `geographicDomain=marine` and, where the item has one, `county=<n>`, in any order) and checks the outcome the scenario gives.
- `harness.mts`: the fake execution context and the answers, shared by both. It is not a test file.

Every step of `errors.feature` is defined in `errors.steps.mts`, so steps of the same text in other directories (ROA-11, ROA-21, ROA-22) do not run here.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). The context has the same members as in ROA-14, with one `{ json: {} }` per input item and real timers. `continueOnFail()` returns `true` in the two scenarios of criterion 2 and `false` elsewhere.
- Parameters are set per input item, by display name, as in `test/acceptance/ROA-14/README.md`: `Resource` `Weather Alert`, `Operation` `Get Many`, `Output` `Simplified`, `Language` `en`, `Geographic Domain` `marine`, then `County` where the scenario gives one. `getNodeParameter(name, i, fallback?)` reads input item `i`. Unset parameters give their `default`.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request, answered by its position: `{ statusCode, statusMessage: '', headers, body }` with lower-case headers and `body` a `Buffer`. A request with no answer given gets 404 with an empty body.

## Answers

- Criterion 1 (and the 503 and 429 of criterion 2): the status, headers `content-type: text/plain` and `content-length`, body `<status> <reason>\nRequest could not be served\n`, uncompressed. Reasons: 400 Bad Request, 403 Forbidden, 404 Not Found, 422 Unprocessable Entity, 429 Too Many Requests, 500 Internal Server Error, 503 Service Unavailable.
- Recording `ma-current-en-marine.json` (criterion 2, and criterion 5 with status 203): the recorded headers of its `.meta.json` with `content-length` set to the compressed size, body gzip-compressed (`content-encoding: gzip`).
- Criterion 3: status 200, `content-type: text/html`, the page the issue gives. Criterion 4: status 200, `content-type: application/json`, the first 4096 bytes of the recording, uncompressed. Criterion 6: status 200, `content-type: application/json`, empty body.

## What is read

- With Continue On Fail off, an error must be thrown by `execute`. "API error": an instance of `NodeApiError`. "input error": a `NodeOperationError` that is not a `NodeApiError`. "the failure cause is X": `error.failure.cause === X`, and for `none`, `error.failure?.cause` is `undefined`. "the message is": `error.message` equals the text exactly. Descriptions are not checked.
- Output items are counted over all outputs of `execute`, in order. An error item's `json` is `toStrictEqual` to `{ error: <message> }`. "paired with input item n": `pairedItem` is `n`, `{ item: n }` or a list of exactly one `{ item: n }`.
- Criterion 2, first scenario: exactly 30 items. Items 2 to 30 hold no `error`, have `json.lang` `en`, and `json.id` equal to the `properties.id` of the recorded features in MET's order.
- Criterion 5: exactly 29 items, none with `error`, ids in MET's order, each with `json.source.warning` exactly `MET Norway marks this product version as deprecated or in beta.`
- Criterion 6: `execute` resolves with no items.
- Requests: "exactly one/two requests are sent" counts the calls of the HTTP helpers.

## Version 2

`tests/ROA-68/v2` keeps one request and the error item for input item 0 in the 429 scenario of criterion 2, in `errors.feature` and in `before-change.test.mts`, and no longer checks the second and third items. What the items after a 429 get moves to ROA-103.
