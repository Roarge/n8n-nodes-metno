# ROA-28: limits of the store, timing without bodies, and pauses after refusals

Date: 2026-12-08

The code is in `nodes/MetNorwayWeather/store.ts` (the store and its limits) and `nodes/MetNorwayWeather/MetNorwayWeather.node.ts` (the checks before a request). The acceptance tests are in `test/acceptance/ROA-28/`; the unit tests of the limits are in `test/store-limits.test.mts`.

## 1. Sizes and counts

- A body is kept only when its size as JSON text is at most 512 kB, which is 524,288 bytes. A larger body is answered and not kept (R-CA-12).
- At most 20 bodies are kept, and their sizes add up to at most 1 MB, which is 1,048,576 bytes (R-CA-12). Kilobytes and megabytes are 1024 bytes here. The acceptance sizes give the same result under either reading.
- The size of a body is measured on the parsed body as JSON text, because that is what is stored. It is kept on the entry as `bodyBytes`.

## 2. Which body goes first

- Bodies are removed least recently used first. A body is used when it is served from the store, and when it is stored. The store keeps the bodies in the order of their last use, so the first key is the least recently used one.
- A CAP file (Weather Alert Get, flagged `lastToEvict`) is removed only when no other body is left (R-CA-12).

## 3. Timing kept without a body

- Every URL the node has asked for keeps its next allowed time under `timings`, even when its body is not kept. The store holds timing for at most 200 URLs (R-CA-13). The URL asked for longest ago, by the time its timing was last written, goes first, together with its body.
- A body keeps its own next allowed time too, so that a stored entry is complete on its own. The two are written together.
- A repeat before the next allowed time with no body stored is an input error, "MET Norway allows this request again at <time>", with the time in the form `2026-12-03T12:30:00Z`.

## 4. Holds and the pause

- After 502, 503 or 504 the URL's next allowed time is at least 60 seconds after the answer. A stored body is still served until then, and a URL with no body gets the input error of section 3 (R-ER-14).
- After 429 every request of the node is paused for 10 minutes (R-ER-13). During the pause a stored body is served, whatever its next allowed time, and a URL with no body gets the input error "Requests to MET Norway are paused until <time>".
- After 403 no pause is set (R-ER-15).
- The pause is kept in the node's own static data under `pausedUntil`, and the timing under `timings`. Nothing is kept outside static data.

## 5. One request per URL in an execution

- The answers of an execution are kept by normalised URL. An item for a URL already answered in the same execution gets that answer with no request, including when its body is not kept (R-CA-14).

## 6. Choices the issue left open

- The hold after a server fault is exactly 60 seconds. The issue gives only a minimum.
- Eviction of a timing also removes the URL's body, so that a body is never kept without its timing.
- A duplicate item in the same execution gets the same source as the first item for that URL, so it is marked as from the store when the first one was. The issue leaves this open.
