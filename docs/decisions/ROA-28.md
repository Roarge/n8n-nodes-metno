# ROA-28: limits of the store, timing without bodies and pauses after refusals

Date: 2026-12-08

The store of ROA-25 keeps its entries in the static data of the node, under `responses`. This issue adds limits to it, keeps timing after a body is dropped, shares one answer among the items of an execution that name the same URL, and backs off after 429, 502, 503 and 504. The code is in `nodes/MetNorwayWeather/store.ts` and `MetNorwayWeather.node.ts`.

## 1. Sizes are decimal

A body of more than 512,000 bytes is not kept, and the store keeps at most 1,000,000 bytes of bodies. The issue leaves open whether kB and MB are 1000 or 1024 bytes; the acceptance sizes give the same result either way, and the decimal reading is used throughout.

## 2. Size of a body

A body is measured as its JSON text in UTF-8, or as the text itself when it is a string such as a CAP file. The size is computed once, when the answer is stored, and kept in the entry as `bodyBytes`, so that the limits do not re-read the bodies on each item.

## 3. Dropping a body keeps its timing

A body over the size limit, or one removed under the count or total limit, has its `body` set to null and keeps the rest of its entry. Its `nextAllowedAt` still holds back the URL, so losing a body never lets the node ask MET early (R-CA-13). `storedEntries` may return such an entry with no body, and it does not count as a stored body.

## 4. Which body goes first

When the store holds more than 20 bodies or more than 1,000,000 bytes of bodies, the body with the oldest `usedAt` goes first. `usedAt` is the receipt time of the answer and is moved to the current time whenever a stored body is served (R-CA-12). CAP files are removed last: a body whose URL is a Weather Alert Get (`/metalerts/` with `cap=`) goes only when no other body is left to remove. This follows the acceptance scenario of criterion 4, where the CAP file was the least recently used but the oldest Forecast body went first.

## 5. Timing for at most 200 URLs

An entry without a body stays while there are at most 200 entries in all. Above that, the entry with the oldest `receivedAt` is removed, together with its timing. A timing that is removed lets the node ask MET again, which the issue's criterion 5 shows.

## 6. One item reads one entry

A repeat is read with `storedEntry`, which copies one entry, instead of `storedEntries`, which copies all of them. The work of an item then does not grow with the size of the store. `storedEntries` remains for tests and for reading the store as a whole.

## 7. Answers shared within an execution (R-CA-14)

Every response the node receives in an execution is kept under its normalised URL, whatever its status. A later item with the same URL takes that response and sends no request, so a failing status, a refused redirect or an unreadable body is shared as well. This check comes after the check of a stored body that is still current, and before the timing refusal, so that a body too large to keep is still shared with a later item of the same execution. A shared response is not stored a second time.

## 8. Pause after 429 (R-ER-13)

A 429 sets a pause of 10 minutes from its receipt. While the pause lasts, every stored body is served from the store, whatever its own next allowed time, and every other item is refused with `Requests to MET Norway are paused until <time>`. The pause is kept in the static data under `pausedUntil`. Within the execution in which the 429 comes, the existing stop of ROA-21 applies.

## 9. Hold after 502, 503 and 504 (R-ER-14)

A 502, 503 or 504 sets the next allowed time of its URL to the receipt time plus 60 seconds, if that is later than the time already kept. A URL with no entry gets one with no body, which keeps the timing. No other URL is held back.

## 10. A 403 sets nothing (R-ER-15)

A 403 keeps no timing and no pause, so the operator may fix the Contact and try again at once.

## 11. Times in messages are rounded up

The time in a message is rounded up to the next whole second, so that a retry at the time named is never refused again. The stored times keep their milliseconds.

## 12. Refusal from the store is an input error

A repeat refused by the timing or by the pause is a `NodeOperationError`, not a `NodeApiError`, since no request was sent.
