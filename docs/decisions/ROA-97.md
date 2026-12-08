# ROA-97: Continue On Fail covers the failures that come after an answer is read

Date: 2026-12-08

The changes are in `execute` in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts` and in `transport.ts`. The acceptance tests are in `test/acceptance/ROA-97/`. Unit tests are in `test/unsupported-encoding.test.mts` and `test/undecodable-status.test.mts`.

## 1. A body the simplifier cannot read

The simplifier is called inside a try statement in `itemsOf`. With Continue On Fail off the error is thrown as it was raised, so the message is the one the run has always given. With it on the item gives one `{ error }` item paired with its input item. The message is the same in both cases, and the loop goes on with the next input item. Raw output does not call the simplifier and is unchanged.

## 2. An unsupported Content-Encoding

`decode` in the transport throws a `UnsupportedEncodingError`, a subclass of `Error` with the same message as before. It also carries the status, the headers and the time of the answer. The alert trigger calls the transport too, and it still sees a plain failure with the same message, so its behaviour does not change.

The node catches that error from the request and gives the answer a status, with the error kept on it as `undecodable`. The answer then goes through the same steps as any answer with that status: the pause after a 429 (R-ER-13), the hold after a 502, 503 or 504 (R-ER-14), and the stop of the run after a 403 or 429 (R-ER-12). The encoding error is checked after those steps and before the redirect and HTML checks, as it was checked before them before the change. With Continue On Fail on, it gives the error item; with it off the run throws it.

The reason for the status handling is that the status is known even when the body is not, and R-ER-12, R-ER-13 and R-ER-14 apply to the status. Without it a 429 in an unsupported encoding would let the next input items send requests to MET.

## 3. Choices the issue left open

- The message of the simplifier's failure is kept as the simplifier raised it. The issue does not decide what such an answer should give, so the change does not add a new message.
- An item that shares its URL with an earlier item takes that item's undecodable answer, as R-CA-14 gives for every status. The answer is not sent again.
