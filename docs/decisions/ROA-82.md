# ROA-82: a body of white space is unreadable for a JSON operation

The fault was in `sendOnce` in `nodes/MetNorwayWeather/transport.ts`, which read a JSON body only when its text was not empty after trimming. Acceptance tests are in `test/acceptance/ROA-82/`, and a unit test for the rule is in `test/transport.test.mts`.

## 1. The rule

A body of a JSON operation, or one whose Content-Type is `application/json`, is parsed whenever it has at least one byte. A body that holds only white space does not parse, so it is flagged unreadable, as ROA-78 flags any body that is not JSON (R-ER-09). The node then gives the unreadable answer, with an error item under Continue On Fail, and stores nothing (R-CA-11).

## 2. A body with no bytes

A body with no bytes at all is still passed on as empty and not flagged. It gives no items under R-OUT-10 and stays as it was, as the issue says.

## 3. Other bodies

The rule covers a 200 or 203 with white space, as the issue asks. A body of white space with another content type, such as `text/plain`, is not parsed and is not flagged, as before, since such a body is not read as JSON by any operation that reads it as text. Tide and Weather Alert Get are not affected.
