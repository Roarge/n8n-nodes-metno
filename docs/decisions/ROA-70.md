# ROA-70: the full source on Sun and Moon items

Date: 2026-12-06

Get Sun Events and Get Moon Events items carried a `source` with only the credit. They now carry the same fields as the other resources, built by `buildSource` in `nodes/MetNorwayWeather/source.ts` from the answer as it was received.

## 1. The product is named by path and version

Both operations name the product `sunrise/3.0`, the path of the request (`/sunrise/3.0/sun` and `/sunrise/3.0/moon`), as the issue asks. The constant `sunriseProduct` (`sunMoon.ts`) holds it, next to the other resources' product constants.

## 2. Raw and Simplified output share the full source

Raw output gets the `buildSource` result with no derived field, since a raw item holds MET's body unchanged and no `timeUtc` (R-OUT-06). Simplified items get the same fields plus `derived: ["timeUtc"]` and the note of R-OUT-06, through `sunMoonItemSource`. This replaces the credit-only constant `sunMoonSource`, which is no longer used. `warning` is added after a 203 by `withStatusWarning`, as for the other resources.
