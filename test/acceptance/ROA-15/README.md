# ROA-15 acceptance tests: pad one-digit counties and refuse half a point

Files:

- `county-and-point.feature` with `county-and-point.steps.mts`: the scenarios of criteria 1 to 6 as the issue gives them, in that order. There are no unit tests.

Every step of the feature is defined in `county-and-point.steps.mts`. It does not use the steps of ROA-11 or ROA-14, but it runs the node the same way ROA-14 does.

## How the node is found and run

- The node is found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). `When the node runs for one input item` calls `execute` once, with the same fake execution context as ROA-14: one input item `{ json: {} }`, `continueOnFail()` returns `false`, and `getNodeParameter(name, 0, fallback?)` gives the value set, or else the `default` of the shown top-level parameter with that name, or else `fallback`, or else it throws.
- Every request, through `helpers.httpRequest` or `helpers.httpRequestWithAuthentication`, gets the answer the scenario gives: `{ statusCode, statusMessage: '', headers, body }` with `body` a `Buffer`. A recorded answer takes its status and lower-case headers from the `.meta.json` and is gzip-compressed. Scenarios with no answer get a 404 with an empty body, but they must send no request.

## How parameters are set

- Settings are applied in this order: `Resource` (`Weather Alert`), `Operation` (`Get Many`), then `Language`, `County`, `Latitude` and `Longitude` in the order the step gives them. A parameter is found by `displayName` among the parameters shown for the values set so far. It may be at the top level or inside a shown `collection`, and exactly one must match. This is the same as in ROA-14.
- A `string` parameter gets the text exactly as the scenario writes it, such as `'3'`, `'03,46'` or `'60.3913'`. Any other type gets `Number(text)`. County, Latitude and Longitude are `string` parameters today, and the County cases of criterion 3 need County to remain one.
- "County left empty" and the coordinate written `empty` are not set at all, so they take the parameter's `default`. The default must mean "no filter", as ROA-14 already requires.

## What is read

- The request: the number of requests sent, the method (absent or `GET`), and the URL built from `url`, `baseURL` and `qs`. The query is split on `&` and compared as raw text in any order, so `county=03` must go out exactly like that.
- Criterion 2 also checks that the expected query equals the query in the request path of `ma-current-en-county46.meta.json`.
- "the item fails with an input error": `execute` throws an error that is an instance of `NodeOperationError` from `n8n-workflow` and not of `NodeApiError`. The message is not checked here. It must still follow R-UI-03.
- "no request is sent": no call to either request helper during the run.
- "the item does not fail": `execute` resolves without throwing, and no output item holds `error`.
