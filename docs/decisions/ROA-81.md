# ROA-81: a 304 moves only the ids of the last full answer

The trigger is `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`. Its acceptance tests are in `test/acceptance/ROA-81/`, and a unit test for a stored body with no list of alerts is in `test/alert-trigger-304-after-no-list.test.mts`.

## 1. A 304 moves the ids of the last full answer only

The ids of the list of alerts in the feed's last full answer, the 200 or 203 stored for its URL, are kept in `fullAnswerIdsByUrl` in the static data of the trigger, one list for each normalised URL. A 304 to a conditional poll sets the last-seen time of those ids to the time of the 304, and of no other id. An id that was missing from that answer keeps the time it was last present, so it is forgotten 7 days after that time (R-TR-03). This narrows section 2 of `docs/decisions/ROA-34.md`, "A 304 means no new alerts, and its ids count as seen now", which counted every stored id as seen, and section 3 of `docs/decisions/ROA-79.md`, "A 304 and the ids of its URL", which did the same for the ids of its URL. The ROA-34 choice that a 304 counts as the ids of the last full answer being present again is kept for those ids, as the issue asks.

## 2. A body with no list of alerts leaves no full-answer ids

A 200 or 203 body that is valid JSON but holds no list of alerts, such as `{}`, `null` or `{"features":[{}]}`, replaces the stored answer of its URL (R-CA-11). The list of full-answer ids of that URL is emptied before the body is read, so the 304s that follow move no id. The poll itself still raises for such a body, as before; what it emits or raises is not part of this choice (ROA-81 leaves it open).

## 3. Static data from before this change

Static data written before this change has no `fullAnswerIdsByUrl`. A 304 then takes the ids from the stored body of its URL when that body is still kept, since the stored body is the last full answer. When the body is not kept, the 304 moves no id, as the store keeps only the timing of such a URL. The next 200 of the URL writes the list.

## 4. Manual runs

A manual run stores no ids and moves none, as ROA-79 section 6 has it. Its 304 revalidates the stored entry only.
