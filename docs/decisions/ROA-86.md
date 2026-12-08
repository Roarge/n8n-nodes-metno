# ROA-86: the alert trigger gives nothing for a 204 or an empty answer

The trigger is `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`. Its acceptance tests are in `test/acceptance/ROA-86/`.

## 1. A 204 is a status the trigger accepts

A poll and a manual run accept a 200, 203 or 204 and give any other status but a 304 to the status error (R-ER-07). A 204 is not an error and gives no items (R-OUT-10).

## 2. A 204 with an HTML type is refused

`htmlSuccessStatuses` in the trigger now holds 200, 203 and 204, as `htmlStatuses` does in the MET Norway Weather node. An HTML page given as a 204 raises the input error "MET Norway does not recognise the request path" with failure cause `configuration-invalid` (R-ER-08, ROA-22 point 6).

## 3. A 204 or an empty body is not stored

An answer with status 204, or a 200 or 203 whose body has no bytes, holds no list of alerts. A poll returns `null` before `storeResponse` and before the seen ids change, so the stored entry of the feed and its ids stay as they were (R-CA-11, R-TR-06). The request still sets `lastRequestAt`, so the 10 minutes of R-TR-02 apply.

A manual run returns `undefined` before storing, so the stored example entry is unchanged and the next manual run is asked again as the store rules allow (R-TR-08).

## 4. Open points

- Whether an empty 200 should replace the stored entry is left open, as the issue says. This change does not store it, so the entry and its Last-Modified stay, and the next poll sends the earlier If-Modified-Since.
- Whether a 204 holds back the next manual run for 10 minutes is left open. This change does not store the 204, so the next manual run is sent at once.
- A 204 to the first poll of a feed URL is not tried by the acceptance tests. It emits nothing and stores nothing, as in section 3.
