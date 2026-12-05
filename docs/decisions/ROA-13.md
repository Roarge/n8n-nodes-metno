# ROA-13: the source block with times and attribution on every item

Date: 2026-12-05

Every Forecast item, in Raw and in Simplified output, carries `source` with `fetchedAt`, `revalidatedAt`, `expires`, `lastModified`, `fromStore`, `product`, `attribution` and `licenceUrl`. The block is built in `nodes/MetNorwayWeather/source.ts` and set in `execute`. The receipt time is taken in `transport.ts`.

## 1. fetchedAt is the receipt time, with milliseconds

`fetchedAt` is the time at which MET's answer arrived, as R-OUT-04 says, and not the `Date` header. The transport reads the clock right after the helper resolves, before the body is decoded, and gives it in `receivedAt`. It is written as ISO 8601 UTC with milliseconds, such as `2026-12-03T21:18:29.000Z`, which is the exact instant. The acceptance tests compare the instant, so either form passes. The later stored-response work needs the exact instant to compute the next allowed time.

## 2. Expires and Last-Modified are read strictly as HTTP dates

A header is converted only when it is an HTTP date in GMT, such as `Thu, 03 Dec 2026 21:48:52 GMT`. The result is `2026-12-03T21:48:52Z`, without fractions, as the acceptance tests compare. Any other value gives null, and so does a missing header. The check is strict on purpose: `Date.parse` would read `0` as a date in the year 2000, and a day that the month does not have would roll over. The header names are matched without regard to case.

## 3. Sun and Moon items keep the credit alone

The specification does not give the value of `product` for any product except `locationforecast/2.0` (R-OUT-04 gives it as an example, and the issue says the others come with their own issues). This change therefore gives the full block only to Forecast items. Sun and Moon items keep `attribution` and `licenceUrl`, as ROA-18 left them. The rest of their block is for the issue that gives their product.

## 4. revalidatedAt is null and fromStore is false

Every answer this change handles is a fresh 200. The 304 path, the stored bodies and `fromStore` true belong to ROA-25 and ROA-26, as the issue says.

## 5. Each item has its own copy of source

Every item gets its own copy of the block, so that a later change to one item does not change the others.

## 6. The credit is kept with the block

`creditSource` in `source.ts` holds `attribution` and `licenceUrl`, the values R-OUT-05 names. The node uses it for Sun and Moon items as well (decision 3). The Forecast block adds the other fields after it, in the order of the worked item in section 7 of the specification.

## 7. No derived fields

A Forecast item holds no value that the node computes, so its `source` has neither `derived` nor `derivedNote` (R-OUT-06). The rules for `timeUtc` and `snapped` come with their issues.
