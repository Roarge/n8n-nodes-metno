# ROA-77 acceptance tests: an empty Tide answer gives no items

Files:

- `empty-tide.feature` with `empty-tide.steps.mts`: the scenarios of criteria 1 to 3, in that order, as the issue gives them, each with a comment naming its criterion. Every step is defined in `empty-tide.steps.mts`, so steps of the same text elsewhere do not run here.
- `before-change.test.mts`: criterion 4. Four unit tests: the six rows of scenario 1, the six rows of scenario 2, the three rows of the table with no rows, and the recorded table. They check the same outcomes as the scenarios. The first two fail before the change. The last two pass before and after it.
- `harness.mts`: the fake execution context, the answers and the checks, shared by both. It is not a test file.

The tests rely on no new file or exported name under `nodes/`. They run the node only.

## How the node is run

- The node and the credential are found as in `test/acceptance/ROA-11/README.md` (`package-loader.mts`). One input item `{ json: {} }`, real timers, fresh static data for each run, a usable credential, `continueOnFail()` as the scenario says.
- Parameters are set by display name, among the parameters shown for the values set so far, at the top level or inside a shown collection, exactly one match, in this order: `Resource` `Tide`, `Operation` `Get`, `Output` (options chosen by name), `Harbour` `oslo` (text), then for Selected Fields `Fields` `total`, set as in `test/acceptance/ROA-32/README.md` (`string`: `total`; `string` with `typeOptions.multipleValues`: `['total']`; `multiOptions`: the value of the matching option). Unset parameters give their `default`. `getNodeParameter(name, 0, fallback?)` reads the item.
- Each call of `helpers.httpRequest` or `helpers.httpRequestWithAuthentication` is one request. The first gets the answer as `{ statusCode, statusMessage: '', headers, body }`, lower-case headers, `body` a `Buffer`. Any later call gets 404 with an empty body.

## Answers

- "status 204 with no body": status 204, headers `{}`, a 0-byte body.
- "status 200 with an empty body": status 200, only `content-type: text/plain;charset=UTF-8` and `content-length: 0`, a 0-byte body.
- "status 200 with a table and no rows": status 200, only `content-type: text/plain;charset=UTF-8`, body lines 1 to 9 of `tw-harbor-oslo.txt`, each followed by `\n`. No `content-length`.
- The recording: the status and headers of `tw-harbor-oslo.meta.json`, the bytes of `tw-harbor-oslo.txt` uncompressed, `content-length` their size.

## What is read

- "exactly one request is sent": one call of the HTTP helpers, whose URL (from `url`, `baseURL` and `qs`) is `https://api.met.no/weatherapi/tidalwater/1.1/` with exactly the query `harbor=oslo`.
- "the node outputs no items": `execute` resolved and its outputs hold no item at all. "the execution does not fail" and "no item has an error key": `execute` resolved and no item has an `error` key.
- "the node stops with the unreadable answer": `execute` throws an instance of `NodeApiError` with `error.failure.cause === 'temporarily-unavailable'` and `error.message` exactly `MET Norway sent a response that could not be read`.
- "721 items, each with exactly the keys": `execute` resolved, 721 items over all outputs, `Object.keys(json)` is `total` and `source` in any order, and `source` is an object. "the first item has total 0.4": `json.total` is the number `0.4`.
