# ROA-31: the Subseasonal Forecast Get operation

Date: 2026-12-05

Subseasonal Forecast is a resource of the node with the operation Get. Its code is in `nodes/MetNorwayWeather/subseasonal.ts` (the coverage, the product and the simplification) and in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts` (the parameters, the request, the 422 and the source). The acceptance tests are in `test/acceptance/ROA-31/`, and the unit tests are in `test/subseasonal.test.mts`.

## 1. The resource and operation values

The Resource option is named `Subseasonal Forecast` with the value `subseasonalForecast`, placed between Ocean Forecast and Sun and Moon to keep the list in alphabetical order. Its Operation is named `Get` with the value `get`, and its action label is "Get a subseasonal forecast for a location", as section 2 of the specification and R-UI-01 give.

## 2. Output is shared and keeps its default

Output is the same parameter as for the other resources, shown for Subseasonal Forecast Get with the Simplified and Raw options. Its default stays Raw, as ROA-11, ROA-12 and ROA-18 left it, until ROA-32 changes the default. The Output description now names Subseasonal Forecast.

## 3. Latitude, Longitude and Altitude are shown

Latitude and Longitude are shown for Subseasonal Forecast Get, and so is Altitude, with the same rounding and range as Nowcast (R-CO-01 to R-CO-04). An empty Altitude sends no altitude. The request is `/subseasonal/1.0/complete` with `lat`, `lon` and, when given, `altitude`, in that order (R-SS-01).

## 4. The items are those of Forecast

Each time step gives one simplified item, named and given units by the shared simplification of Forecast, so `data.next_24_hours.details.precipitation_amount` becomes `next_24_hours_precipitation_amount` and the 7-day values become `next_7_days_...` (R-OUT-07, R-OUT-08). A step without 7-day values has no field starting with `next_7_days_`, and no units entry for one. The item keeps `time`, `latitude`, `longitude`, `altitude` (when MET sends a third coordinate), `updated_at` and `units`. The issue neither requires nor forbids the coordinates and `updated_at`, and the Forecast form is kept so that the items read the same across resources.

## 5. The source names the product subseasonal/1.0

Every Subseasonal Forecast item, Raw or Simplified, carries the full `source` block that a Forecast item carries, with the product `subseasonal/1.0`, the same as the path of the request. This follows the choice of ROA-23 and ROA-29 for products whose name is known. The items hold no derived field, so the source has neither `derived` nor `derivedNote` (R-OUT-06).

## 6. The 422 names the coverage

A 422 is reported through `statusError` with the resource display name `Subseasonal Forecast` and the coverage "Norway, Sweden, Finland and Denmark", which section 9 of the specification gives. The message is "The location is outside the area covered by Subseasonal Forecast". The description is the line of MET's text that `statusError` takes, followed by "Subseasonal Forecast covers Norway, Sweden, Finland and Denmark." The 422 rule itself, and how the line is chosen, belong to ROA-21.
