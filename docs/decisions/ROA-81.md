# ROA-81: a 304 moves only the ids of the last full answer

Date: 2026-12-08

The trigger is `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`. The acceptance tests are in `test/acceptance/ROA-81/`.

## 1. Which ids a 304 moves

A 304 to a conditional poll moves the last-seen time of the ids of the feed's last full answer (the stored 200 or 203 body of the feed URL) to the time of the 304. It moves no other id. An id that was missing from that answer keeps the time it was last present, so it is forgotten 7 days after that time (R-TR-03). This keeps the choice of ROA-34 section 2 that the ids of the last full answer count as still in force, and changes only the ids that were not in it.

## 2. Where the ids come from

The stored entry's body is the last full answer, because a 304 revalidates the entry and keeps its body (R-CA-08). The ids are read from that body with the same simplification as a 200, so no new static data key is needed.
