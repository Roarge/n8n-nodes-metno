# ROA-8 acceptance tests: requests by GET over HTTPS, one at a time

Files: `requests.feature` (the scenarios of the issue, unchanged) and `requests.steps.mts` (their step definitions).

## What the tests rely on

One module, `nodes/MetNorwayWeather/transport.ts`, with this named export:

```ts
import type { IHttpRequestOptions, IN8nHttpFullResponse } from 'n8n-workflow';

export function createMetRequester(
	send: (options: IHttpRequestOptions) => Promise<IN8nHttpFullResponse>,
	contact: string,
): (path: string) => Promise<{ body: unknown }>;
```

- `send` stands for n8n's HTTP helper. In the node it is a call to `this.helpers.httpRequest` or `httpRequestWithAuthentication`. The tests pass a fake. `contact` is the Contact, always `https://vaerlogg.no/kontakt` here.
- `createMetRequester` returns a function for one execution. Each call of that function is one request for `path`, the part after `https://api.met.no/weatherapi`, starting with `/`, with its query encoded as it should go out. The tests make every call at once, without waiting for earlier calls.
- Spacing and one-at-a-time hold among the calls of one returned function only. A new `createMetRequester` starts with no wait: its first request goes out at once.
- The steps load the module with a dynamic `import()` of the path above, with its `.ts` extension.

### What the tests read from each call of `send`

- `options.url`: the full URL, `https://api.met.no/weatherapi` followed by the path byte for byte. `options.baseURL` must be absent and `options.qs` absent or empty.
- `options.method`: `'GET'`. An absent method counts as GET.
- `options.headers`: exactly one `Accept-Encoding` header with the value `gzip, deflate`, and exactly one `User-Agent` header equal to `buildUserAgent(contact)` from `credentials/userAgent.ts`. Header names are compared without regard to case.
- The start time of a request is `Date.now()` when `send` is called.

Other options are not checked.

### What the fake `send` gives back

- It resolves to `{ statusCode, statusMessage: '', headers, body }` whatever the status, 4xx and 5xx included. It does not throw for a failing status.
- `headers` has lower-case names. `body` is a `Buffer` holding the bytes as MET sent them. When `headers['content-encoding']` is `gzip`, the bytes are still gzip-compressed and the requester must decompress them. The fake does the same whatever `encoding`, `json` or other options are passed.
- A network fault rejects with an `Error` whose `code` is `ECONNRESET` (connection reset) or `ECONNREFUSED` (connection refused).

### What the tests read from the result

- For a 200 with `content-type` `application/json` the promise resolves to an object whose `body` is the parsed JSON value.
- For a 200 with the recorded Tidalwater `content-type` (`text/plain;charset=UTF-8;name=...`) `body` is the text, decoded as UTF-8, unchanged.
- For any other outcome (failing status, cut-short body, network fault) the tests accept a resolved or a rejected promise. They only count the calls of `send`.

### Time

Every scenario runs on vitest's fake clock, starting at 0 ms, with `setTimeout`, `clearTimeout`, `setInterval`, `clearInterval`, `Date` and `performance` faked. Wait with `sleep` from `n8n-workflow` (the n8n linter forbids `setTimeout` in node code) and measure with `Date.now()`. `setImmediate` is not faked. The steps let the fake clock run for up to 10 s for the requests to settle, and in criterion 8 a further 5 minutes, during which `send` must not be called again.

## Step texts

The step files of all features are loaded together. The step texts of `requests.feature` are defined in `requests.steps.mts` and must not be defined again elsewhere.

## Not covered

The exact User-Agent text (ROA-6), the Contact check (ROA-7), redirects and bodies that do not parse (ROA-22), how statuses and network faults are reported (ROA-21), the store and quiet periods (ROA-25, ROA-26, ROA-28), and any time limit on an answer.
