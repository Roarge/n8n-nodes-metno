# ROA-68: Weather Alert answers handled as the other resources handle them

Date: 2026-12-06

Weather Alert Get Many used to return early from the execute loop, before the shared handling of MET's responses, so its failing statuses, HTML pages, cut-off bodies and 203 answers were handled by its own code. It now builds its path in `alertPath` (`nodes/MetNorwayWeather/MetNorwayWeather.node.ts`) and takes the shared path like the other resources.

## 1. The 422 names Weather Alert, with MET's line and no coverage

The statuses go to `statusError` with the resource `Weather Alert`. Section 9 names no coverage for Weather Alert, so the 422 description holds MET's own line only, as Forecast does (R-ER-04).

## 2. An empty Simplified answer gives no items, for Weather Alert only

A 200 or 203 with an empty body gives no items in Simplified output (R-OUT-10). Raw output of an empty body and the same rule for the other resources belong to ROA-32, so they are not changed here.

## 3. A 203 warning on Weather Alert items

Weather Alert items in Raw and Simplified output carry `source.warning` for a 203, as the other resources do (R-ER-10, ROA-22 decision 8). Weather Alert `source` still holds only the credit, without `fetchedAt`, `expires` and the other fields of R-OUT-04. Adding them is a separate change and is not made here.

## 4. Stopping after 403 or 429 applies to Weather Alert

The execution's stop after a 403 or 429 (R-ER-12) already applies to every resource in the loop, so Weather Alert gets it without its own code.
