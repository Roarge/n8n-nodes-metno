# ROA-99: the alert trigger records the overload signals of an undecodable answer

Date: 2026-12-09

The changes are in `poll` and `manualSample` in `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`. The acceptance tests are in `test/acceptance/ROA-99/`.

## 1. The status of an undecodable answer

The request of the trigger is sent through a helper, `answerOf`, which catches the `UnsupportedEncodingError` that the transport throws (ROA-97) and gives the answer its status, headers and time, with the error kept on it as `undecodable`. This is the same shape the MET Norway Weather node uses (ROA-97), so the pause after a 429 (R-ER-13) and the hold after a 502, 503 or 504 (R-ER-14) are recorded by the existing `recordOverload` before anything else is decided.

## 2. The error is thrown after the signals are recorded

Right after `recordOverload`, `throwForUndecodable` throws the error, so the run or poll fails with the message the trigger gave before the change. Nothing is stored for the answer: the stored body, status and `Last-Modified` stay as they were (R-CA-11), and a URL with no entry gets only its timing (R-CA-13). A manual run does not move the stored ids or the time of the last poll (R-TR-07).

## 3. Choices the issue left open

- The error is thrown as the transport raised it, so its class is `UnsupportedEncodingError`. The issue leaves the class of this error open, and the message is unchanged.
- A body in an unknown Content-Encoding is not read, as the issue's out-of-scope section leaves that open.
