# ROA-96: a manual run asks for the example in full once its body has been removed

Date: 2026-12-08

The change is in `manualSample` in `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`. The acceptance tests are in `test/acceptance/ROA-96/`.

## 1. A conditional request needs a kept body

The manual run sends `If-Modified-Since` with the stored `Last-Modified` only when the entry of the example URL still holds its body, as the MET Norway Weather node does (R-CA-07, R-CA-08). An entry whose body was removed by the limits of the store (R-CA-12, R-CA-13) keeps its timing but is asked for in full, so a 304 never reaches an entry without a body. The 200 that comes back is stored as any 200 is (R-CA-11), and the run returns its first alert with `sample` true and `source.fromStore` false.

The status 203 rule (R-CA-09) and the one request per run (R-CA-14) are unchanged. The poll of a feed URL is not changed (see the issue's out of scope).
