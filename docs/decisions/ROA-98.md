# ROA-98: Weather Alert Get takes no product minimum

Date: 2026-12-09

The change is in `execute` in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`: the branch for `capRequest` no longer sets `minimumMs` to `alertMinimumMs`, so it stays zero. The acceptance tests are in `test/acceptance/ROA-98/`.

## 1. The minimum of a CAP file

Weather Alert Get is named in neither R-CA-04 nor R-CA-05, so by R-CA-03 its product minimum is zero. Its next allowed time is the later of `Expires` moved to the local clock and five minutes after the receipt. Get Many, Get Examples and the alert trigger keep the 10 minutes of R-CA-05 and R-TR-08, and every other product keeps its minimum.

## 2. Choices the issue left open

- No unit test was added beyond the acceptance tests, which already run both scenarios through the node. The change is one assignment removed.
- The README needs no change: its "Minimum intervals" list already names only Get Many and Get Examples.
