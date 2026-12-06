# ROA-15: Pad one-digit counties and refuse a latitude without a longitude

Date: 2026-12-06

The County and the point of Weather Alert Get Many are checked in `nodes/MetNorwayWeather/alerts.ts` (`countyText` and `pointText`) before `alertPath` builds the query, so a refused value sends no request.

## 1. County is one or two digits, padded to two

County accepts one or two digits, and a value of one digit gets a leading zero, so `3` is sent as `03` (R-AL-02). The check is on the text after the surrounding spaces are removed; the spaces are not sent. The value `0` is sent as `00`, which the issue leaves unspecified and which is not handled here.

## 2. Other County values are refused

Any County that is not one or two digits, such as `123`, `4a`, `-3`, `3.0` or `03,46`, is refused with an input error before a request. The message says that County takes one or two digits for one county. The issue fixes no message text, and the message names no error, problem, failure or mistake (R-UI-03).

## 3. Empty County is not refused

An empty County sends no `county` parameter, as before.

## 4. Latitude and Longitude must come together

When one of Latitude and Longitude is set and the other is empty, the item stops with an input error before a request, and the message says that both must be given together, or both left empty. Before, the message came from the coordinate rounding and named the empty parameter as not a finite number. Both empty sends no point filter. Rounding and range checks stay with ROA-9 (`prepareCoordinates`).
