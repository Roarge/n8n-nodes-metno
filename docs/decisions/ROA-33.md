# ROA-33: Weather alert trigger that emits new alerts by id

Date: 2026-12-07

The trigger is `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`, listed in `package.json`. Its icon is a copy of the main node's icon in the same folder. The acceptance tests are in `test/acceptance/ROA-33/`.

## 1. Where the query is built

The filters of Weather Alert Get Many and of the trigger are turned into the path by `alertCurrentPath` in `nodes/MetNorwayWeather/alerts.ts`. The main node's `alertPath` now calls it, so both share one rule for the language, the filters, the County and the point (R-AL-01 to R-AL-03).

## 2. The 10-minute floor counts failed requests

The time of each request is stored in the trigger's static data before the request is sent, so a request that fails, such as a 503, also starts the 10 minutes (R-TR-02). A poll less than 10 minutes after that time sends nothing and gives no items. A stored time that is later than the clock, which happens only if the clock went back, does not block polling.

## 3. Ids and the 7-day window

The static data holds each id with the time it was last in the feed. A poll first forgets every id whose last time is 7 days or more before the poll. An alert is new when its id is not stored at that point. Then every id in the feed is stored with the poll's time (R-TR-03). `lastChange` and `Last-Modified` are not read for this purpose.

## 4. The first poll

The first poll is the one that finds no stored ids. It stores the ids of the feed and emits nothing, unless Include Alerts Active at Start is on, in which case it emits every alert in the feed (R-TR-04). The first poll is marked by the absence of the stored id map, and the map is stored even when the feed is empty. So an empty first feed still ends the first poll: the next poll emits every alert it finds that was not in the empty feed. The issue does not say whether an empty first feed should count as the first poll, so this choice is recorded here.

## 5. Items

Items are the simplified alert items of `simplifyAlerts`, one `{ json }` each, with no `source` (R-AL-04, R-AL-05). Include Geometry adds the geometry as Get Many does. The order of the emitted items is the order of the feed.

## 6. Failed polls

A status other than 200 or 203 throws the API error of section 9 through `statusError`, and a body that does not parse throws `unreadableResponseError`. The stored ids are not changed by a failed poll, since they are stored only after the answer has been read. Redirects refused by R-REQ-06 and HTML answers are not given their own errors here. That belongs to ROA-34 and ROA-21, as the issue says. An HTML answer with status 200 fails as a plain error for the missing list of alerts.

## 7. Credential and transport

The trigger uses `getContact` for the User-Agent, `httpRequestWithAuthentication` with the credential type, and `createMetRequester`, as the main node does. No store entry or `If-Modified-Since` is kept for the feed; both belong to ROA-34 (R-TR-05).
