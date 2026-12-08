# ROA-79: the alert trigger keys its state by feed URL

The trigger is `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`. Its acceptance tests are in `test/acceptance/ROA-79/`.

## 1. One store entry and one set of ids for each normalised feed URL

The trigger keeps its answers in the node store (ROA-25) under the normalised URL of each request, as R-TR-05 and R-CA-01 say, and it keeps the ids it has seen under that same URL in `seenByUrl` in its static data. A change of Language or of a filter therefore starts the new URL from its own state, and going back to the old settings finds the old state again. The 10-minute floor of R-TR-02 stays one for the whole trigger, and `lastRequestAt` is still one value.

## 2. The next allowed time and If-Modified-Since come from the URL's entry

Before a request the trigger reads the entry of its URL. Before that entry's next allowed time (R-CA-03: Expires moved to the local clock, the 10-minute minimum, the five-minute floor, whichever is latest) nothing is sent and the poll gives nothing. Otherwise it sends `If-Modified-Since` with the stored Last-Modified of that URL only (R-CA-07), and none when the entry has status 203 (R-CA-09) or no Last-Modified.

## 3. A 304 and the ids of its URL

A 304 to a conditional request revalidates the entry of its URL, as R-CA-08 has it, and counts the ids of that URL as seen now, as ROA-34 decided. The ids of other URLs are not touched.

## 4. The first poll of a URL

The first poll of a URL the trigger holds no ids for stores them and emits nothing, or emits every alert when Include Alerts Active at Start is on (R-TR-04). Ids of another URL do not count.

## 5. Keys of earlier versions

The keys `feedLastModified` and `seenAlerts` of the earlier version are deleted at the next poll that is not a manual run. Their ids are not moved to a URL, because the URL they belonged to is not known once the settings have changed. So after an upgrade, with Include Alerts Active at Start on, the first poll of each URL emits every alert in force once. This is a consequence the issue does not address and is noted in the CHANGELOG.

## 6. Static data of the manual run

The manual run is unchanged. It shares the store with the feed, under its own URL, and its 10-minute rule is unchanged (ROA-34).
