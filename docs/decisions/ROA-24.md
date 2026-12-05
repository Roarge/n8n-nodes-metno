# ROA-24: the Nowcast Get operation

Date: 2026-12-05

Nowcast is a resource of the node with the operation Get. Its code is in `nodes/MetNorwayWeather/nowcast.ts` (the simplification) and in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts` (the parameters and the request). The acceptance tests are in `test/acceptance/ROA-24/`, and the unit test of the simplification is `test/nowcast-simplify.test.mts`.

## 1. radar_coverage is copied to every item and is not a unit

Each simplified Nowcast item holds `radar_coverage` at the top level of its json, with the text of `properties.meta.radar_coverage` as MET sends it. It is not put in `units`, because it has no unit (R-NC-02). Steps with no values still carry it.

## 2. A missing radar_coverage gives null

If MET sends an answer without `radar_coverage`, every item carries `radar_coverage` as null. The issue asks that every item carry the field, and null keeps the field present without inventing a value. The choice is not in the specification.

## 3. The naming and units of Forecast are reused

Nowcast items come from the same simplification as Forecast items (`simplifyForecast` in `simplify.ts`), so the names, the units, the item order and the fields `latitude`, `longitude`, `altitude` and `updated_at` are the same. The issue neither requires nor forbids the last four on Nowcast items, and they are kept because the shared code gives them. A step that holds only `precipitation_rate`, or no value, gives an item with only the values MET sent for it and with `units` holding only the entries for those values (R-NC-03).

## 4. Nowcast has no Detail parameter

The request is always the `complete` product, as R-NC-01 states, so the Detail parameter is not shown for Nowcast. The Altitude parameter is shown for Nowcast Get and is sent in the same way as for Forecast: rounded and left out when empty.

## 5. The source block of Nowcast keeps the credit alone

The specification does not give a `product` value for Nowcast, so, as ROA-13 decided for Sun and Moon, Nowcast items carry `attribution` and `licenceUrl` in `source` and no other source field. The full source block for Nowcast is left to the change that gives its product. `buildSource` is now used only for Forecast, which keeps the Forecast source as ROA-13 built it.

## 6. The 422 names the Nowcast coverage

A 422 is reported through `statusError` with the resource display name `Nowcast`, which gives the message "The location is outside the area covered by Nowcast", and with the coverage "Norway, Sweden, Finland and Denmark", which the description adds after MET's own line. The coverage is the list that section 9 of the specification gives.

## 7. The Output description names Nowcast

The description of the Simplified option now reads "Forecast and Nowcast" in place of "Forecast", since Nowcast has the same form of output.
