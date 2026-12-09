# ROA-89: a 204 sets the next allowed time of its URL

The change is in `noContentAnswer` of `nodes/MetNorwayWeather/store.ts`, called from `execute` of `nodes/MetNorwayWeather/MetNorwayWeather.node.ts` and from `poll` and `manualSample` of `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`. Its acceptance tests are in `test/acceptance/ROA-89/`.

This change reverses two choices of earlier issues, as `docs/decisions/README.md` asks:

- `docs/decisions/ROA-87.md`, section 2, "Next allowed time after a 204 is not set", and the last point of its section 3, "Open points left as they were" (a 204 to a URL with no entry gives it no entry). Both are reversed here.
- `docs/decisions/ROA-86.md`, section 4, "Open points", the second point (the next manual run is sent at once after a 204) and the third point (a 204 to the first poll of a feed URL is not tried). Both are reversed here.

## 1. A 204 sets the next allowed time of its URL

A 204 sets the next allowed time of its URL, computed as R-CA-03 gives it for an answer received at that time: from its `Expires` and `Date` when it has them, and never earlier than the product minimum and the five-minute floor. A 204 with no `Expires` gives the product minimum. This holds for every operation of the MET Norway Weather node and for the trigger's polls and manual runs.

## 2. A stored entry keeps everything but its next allowed time

When the URL has a stored entry, only its `nextAllowedAt` changes. Its body, status, `Last-Modified`, `Expires`, `Date` and receipt time stay as they were, so a later request still sends the stored `Last-Modified` as `If-Modified-Since`, and a request before the new time returns the stored body as from the store (R-CA-06).

## 3. A 204 to a URL with no entry gives it a timing-only entry

A URL with no entry gets one with no body, status 204, and the next allowed time of section 1, as the entry kept after a 502 under R-ER-14 is. A request before that time fails with "MET Norway allows this request again at <time>" (R-CA-13).

## 4. Choices within the same rule

- The 204 sets the next allowed time, not the later of it and the old one. The request that gets the 204 was sent after the old time, so the new time is later in every case the rule can produce.
- A 204 that is answered to a request sharing its URL with an earlier item of the same execution sets nothing, as the earlier item's answer is used (R-CA-14).
- A 204 to a Weather Alert Get request with a CAP `cap=` URL sets the time as well, since Weather Alert Get is in scope.
- A 204 with an HTML content type stays the error of R-ER-08 and sets nothing (ROA-86).

## 5. Open points left as they were

- A 200 or 203 with an empty body is still handled as before (ROA-86, ROA-87).
- The 10 minutes of R-TR-02 between the trigger's polls, and the stored ids, are unchanged.
