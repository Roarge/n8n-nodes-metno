# ROA-87: a 204 replaces the stored answer of the MET Norway Weather node

The change is in `execute` of `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`. Its acceptance tests are in `test/acceptance/ROA-87/`.

## 1. A 204 is not stored

An answer with status 204 is not passed to `storeResponse`, for any operation. It gives no items (R-OUT-10), and the stored entry of its URL stays as it was, with its body, status, `Last-Modified` and timing (R-CA-11). The next request after the allowed time then sends the stored `Last-Modified` as `If-Modified-Since` (R-CA-07), and a 304 returns the stored body as from the store (R-CA-08).

## 2. Next allowed time after a 204 is not set

A 204 sets no next allowed time for its URL. R-CA-11 leaves the entry as it was apart from what R-ER-13 and R-ER-14 set, and the issue leaves open whether a 204 should set one. The alert trigger also stores nothing for a 204 (ROA-86, section 4), so the choice matches it.

## 3. Open points left as they were

- A 200 or 203 with an empty body is still stored by the MET Norway Weather node, as the issue leaves it open.
- A 204 to a URL with no stored entry gives that URL no entry.
