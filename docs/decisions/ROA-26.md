# ROA-26: serve repeats from the store and revalidate with If-Modified-Since

Date: 2026-12-06

A request whose normalised URL has a stored entry is answered from the store while its next allowed time has not passed, and sends nothing (R-CA-06). After that time it is sent with `If-Modified-Since` set to the stored `Last-Modified` (R-CA-07). A 304 keeps the stored body and refreshes the timing (R-CA-08). The code is in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`, `transport.ts`, `store.ts` (`revalidatedEntry`) and `source.ts` (`buildSource`).

## 1. A repeat exactly at the next allowed time is sent

The store answers only when the current time is before `nextAllowedAt`. At that instant or later, the node asks MET again. The specification leaves the instant open, and the scenarios avoid it.

## 2. Conditional request only for a stored 200 with Last-Modified

`If-Modified-Since` is sent only when the entry has status 200 and a `Last-Modified` header, and its value is the stored raw header, byte for byte. An entry with status 203 is never revalidated (R-CA-09), so its repeat after the next allowed time is a plain request. An entry without `Last-Modified` is also asked for again without the header, because there is no value to send.

## 3. A 304 counts as a revalidation only for a conditional request

A 304 is taken as MET's answer to the stored body only when the request carried `If-Modified-Since`. Any other 304 keeps the status error it had before.

## 4. What a 304 changes in the entry

Only the fields R-CA-08 names change: `expires` and `date` take the 304's raw values, `receivedAt` and `revalidatedAt` the receipt time of the 304, and `nextAllowedAt` is computed by R-CA-03 with the product minimum of the request. The body, status, `lastModified` and `fetchedAt` stay as they were. The entry is written before the items are made.

## 5. Items from the store have the same shape as fresh ones

A body served from the store, or revalidated by a 304, goes through the same code that makes the items of a fresh answer, so Raw and Simplified output, the Ocean Forecast and Sun and Moon source fields and the 203 warning are the same. The `source` of such an item has `fromStore` true, `fetchedAt` set to the time the body was first fetched, `revalidatedAt` set to the time of its last 304 (null when there has been none), and `lastModified` and `expires` taken from the entry.

## 6. The same conditional header on redirects

A followed redirect (R-REQ-06) carries the same `If-Modified-Since` as the request it follows.

## 7. Products without a minimum

Resources without a product minimum (R-CA-03) are served from the store until the five-minute floor has passed, as the rule for every product says.
