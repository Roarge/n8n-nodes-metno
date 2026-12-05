# ROA-18: Sun and Moon operations with four event items per request

Date: 2026-12-05

Get Sun Events and Get Moon Events ask the Sunrise service for a location, an optional Date and an optional Offset. The request code is in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`, the Date check in `nodes/MetNorwayWeather/date.ts`, and the Simplified items in `nodes/MetNorwayWeather/sunMoon.ts`. The Offset check is ROA-17's `prepareOffset`, which the node calls unchanged.

## 1. Date and Offset are sent only when they are set

An empty Date and an empty Offset are left out of the query. A Date is checked by `prepareDate` before any request: it must be `YYYY-MM-DD` and a day that exists in the calendar. A refused Date is an input error (`NodeOperationError`) and no request is sent. The message text is ours, as the issue leaves it open. Spaces around a Date are refused, not trimmed, because R-SM-01 gives the form exactly.

## 2. Each simplified item takes its event's fields, and no others

Rise and set events (`sunrise`, `sunset`, `moonrise`, `moonset`) take `azimuth`. Solar noon and midnight and the high and low moon (`solarnoon`, `solarmidnight`, `high_moon`, `low_moon`) take `disc_centre_elevation` and `visible`. An item holds the fields MET sends for its event. A field of its event that MET leaves out is held as `null`, and a field of another event is never added. This keeps the blank cells of the acceptance tables absent.

## 3. A missing event object or a null time gives null fields

An event whose object is missing, or whose `time` is null or missing, still gives its item. Its `time` and `timeUtc` are `null`, and so are its event fields (R-SM-04). The item order is fixed by R-SM-03, whatever order MET uses in `properties`.

## 4. timeUtc is null only where there is no time

R-SM-05 asks for `timeUtc` on every Sun and Moon item, but the value for an event with a time belongs to ROA-19. Until ROA-19 lands, an item with a time has no `timeUtc` key, and it is not computed here. An item whose time is null or missing carries `timeUtc: null`, as the issue requires. `moonphase` is not added to the moon items, which is also ROA-19.

## 5. body, latitude, longitude and the interval come from the answer

`body` is MET's `properties.body`, and the name of the operation (`Sun` or `Moon`) when MET gives none. `latitude` and `longitude` come from `geometry.coordinates`, as they do for Forecast, and `intervalStart` and `intervalEnd` are the two values of `when.interval`, copied unchanged. A missing value of these is `null`.

## 6. Output keeps its default and is shared with Forecast

Output still defaults to Raw, as ROA-12 decided and ROA-32 will change. Output, Latitude and Longitude are the same parameters for both resources, shown for Forecast Get and for both Sun and Moon operations. Detail and Altitude stay Forecast-only. The Output description now names both resources.

## 7. Each simplified item carries the attribution and licence in source

As for Forecast in ROA-12, `source` holds `attribution` and `licenceUrl`. The other fields of `source` (ROA-13) and the derived-field marking are not added here.

## 8. Other statuses stop the node, as for Forecast

A status other than 200 or 203 stops the node with the same error as Forecast Get. How empty and 204 answers are reported is ROA-21's, and a response without `properties` stops the node with an error that names what is missing.

## 9. Date and Offset have no description or placeholder yet

Their parameter descriptions and examples are ROA-35's, so the parameters carry only their name, type and default.
