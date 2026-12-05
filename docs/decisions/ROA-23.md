# ROA-23: the Ocean Forecast Get operation

Date: 2026-12-05

Ocean Forecast is a resource of the node with the operation Get. Its code is in `nodes/MetNorwayWeather/ocean.ts` (the coverage, the inland answer and the simplification), `nodes/MetNorwayWeather/source.ts` (the note and the `snapped` marking) and `nodes/MetNorwayWeather/MetNorwayWeather.node.ts` (the parameters and the request). The acceptance tests are in `test/acceptance/ROA-23/`, and the unit tests of the simplification are `test/nodes/MetNorwayWeather/ocean.test.mts`.

## 1. The resource and operation values

The Resource option is named `Ocean Forecast` with the value `oceanForecast`, the value that R-UI-01 lists. Its Operation is named `Get` with the value `get`, as for the other resources, and its action label is "Get an ocean forecast for a location".

## 2. Latitude and Longitude are shown, Altitude is not

Ocean Forecast takes latitude and longitude only (R-OC-01), so the Altitude parameter is not shown for it and no altitude is sent. The Output parameter is shown for it, with the Simplified and Raw options.

## 3. A point on land fails in Simplified output only

A 200 answer with `properties.meta.error` set and an empty `properties.timeseries` is the answer for a point on land (R-OC-02). In Simplified output it fails the item with an input error, a `NodeOperationError` with the failure cause `configuration-invalid`, the message "There is no ocean forecast for this location" and the description "Ocean Forecast has data only for points at sea. Choose a point at sea or nearer the coast." Raw output gives MET's answer unchanged as `data`, as the specification requires for Raw.

The check reads `meta.error` as set when it is neither absent nor null. The specification gives no other rule for this field.

## 4. Continue On Fail is not applied to the inland failure

The failure is thrown whether or not Continue On Fail is on. The specification places the turning of this failure into an error item under the general rule of ROA-32, so this change does not implement it.

## 5. An answer with time steps and a `meta.error` gives items

The specification does not say what happens when `meta.error` is set and `timeseries` is not empty. This change outputs the items, because the time steps are MET's data. An answer with an empty `timeseries` and no `meta.error` gives no items, under R-OUT-10. Its general rule is ROA-32's.

## 6. Coordinates and the `snapped` marking

Every simplified item carries `latitude` and `longitude` from the geometry of the answer (the returned point, where MET gives the longitude first), `requestedLatitude` and `requestedLongitude` as they were sent after rounding, and `snapped`. `snapped` is true when the returned latitude or longitude is not equal to the requested one, compared as numbers. So a point that MET does not move is not snapped, even when it was typed with more decimals (R-OC-03). The requested values are numbers, not the text sent.

## 7. The source of an Ocean Forecast item

Every Ocean Forecast item, Raw or Simplified, carries the same `source` block as a Forecast item: `fetchedAt`, `revalidatedAt`, `expires`, `lastModified`, `fromStore`, `product` (`oceanforecast/2.0`), `attribution` and `licenceUrl`. R-OUT-04 asks for it on every item, and the Nowcast choice of ROA-24 (credit only) is not repeated here because the product is known.

A simplified item also holds `derived` `["snapped"]` and the `derivedNote` of R-OUT-06, whether `snapped` is true or false. A Raw item holds no derived field, so it has neither.

## 8. The names and units are those of Forecast

The values of a simplified item are named and given units by the shared simplification of Forecast (`simplifyForecast`), so `data.instant.details.sea_water_temperature` becomes `sea_water_temperature` with the unit `celsius`. The item keeps `time`, `updated_at` and `units` as Forecast items do, and has no `altitude`, since the geometry has two coordinates.

## 9. The coverage for a 422

A 422 is reported through `statusError` with the resource display name `Ocean Forecast` and the coverage "the seas of Northern and Western Europe". The message is "The location is outside the area covered by Ocean Forecast", and the description is MET's own line followed by "Ocean Forecast covers the seas of Northern and Western Europe." The specification's section 9 gives this coverage.

## 10. The Output description names Ocean Forecast

The description of the Simplified option now reads "Forecast, Nowcast and Ocean Forecast" in place of "Forecast and Nowcast", since Ocean Forecast has the same form of output.
