# ROA-69: the full source on Weather Alert and Nowcast items

Date: 2026-12-06

Weather Alert Get Many and Nowcast Get items carried a `source` with only the credit (and `warning` after a 203). They now carry the same fields as Forecast items, built by `buildSource` in `nodes/MetNorwayWeather/source.ts`, from the answer as it was received.

## 1. The products are named by path and version

`product` is `metalerts/2.0` for Weather Alert and `nowcast/2.0` for Nowcast, as the issue asks. The constants `alertsProduct` (`alerts.ts`) and `nowcastProduct` (`nowcast.ts`) hold them, next to the other resources' product constants.

## 2. The same source in Simplified and Raw output

Both outputs get the same `buildSource` result, with `warning` added after a 203 by `withStatusWarning`, as the other resources do (R-ER-10). No derived field is added, so the source has neither `derived` nor `derivedNote` (R-OUT-06).

## 3. The earlier note about Nowcast is withdrawn

Decision 3 of ROA-13 kept Nowcast items to the credit until their product was given. With this change Nowcast items carry the full source, so that note no longer holds. The ROA-68 record also said that adding these fields was left for a later change; this is that change.
