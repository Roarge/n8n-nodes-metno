# ROA-74: a body that cannot be decoded is unreadable

Date: 2026-12-06

A 200 whose body is not empty but cannot be decoded stopped the node, with Continue On Fail on or off. `DecompressionStream` throws a `TypeError` with an empty message for a corrupt or cut-off gzip or deflate stream, and `request` had no catch for it, so the error escaped `execute`'s error handling.

## 1. Where the check sits

`inflate` in `transport.ts` catches the failure of `DecompressionStream` and gives `undefined`, and `decode` passes that on. `sendOnce` returns a response flagged `unreadable`, with an empty body, when it gets `undefined`. Nothing is thrown, so the lint rule that asks for node errors on re-thrown errors does not apply. An unsupported encoding still throws as before. The node already checks that flag for a 200 or 203 body (R-ER-09), so the unreadable answer, its error item and its pairing with the input item all come from existing code.

## 2. Deflate fallback

A deflate body is tried in the zlib format and then in the raw format. Only when both fail is the body reported as undecodable, so the error is the same as for gzip.

## 3. What is not changed

- An unsupported Content-Encoding still throws. It is out of scope for this issue.
- A failing status whose body cannot be decoded now returns the status with an empty body, so it gives the status error and no longer stops the node. The issue leaves that case out of scope, and this is a side effect of the same catch.
