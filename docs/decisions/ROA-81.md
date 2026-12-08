# ROA-81: a 304 moves only the ids of the last full answer

Date: 2026-12-08

The trigger is `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`. The acceptance tests are in `test/acceptance/ROA-81/`.

## 1. The ids of the last full answer

For each normalised feed URL the trigger keeps, in its static data under `fullAnswerIdsByUrl`, the ids that the last 200 or 203 answer of that URL lists. The ids are the keys of `seenByUrl`, made as `String(id)`. The list is replaced by every 200 or 203 answer of the URL, including one whose body is valid JSON with no list of alerts, such as `{}`, which then has an empty list (R-CA-11). It is recorded before the body is read, so a body that makes the poll throw still counts as the last answer.

## 2. A 304 moves those ids and no others

A 304 to a conditional poll still emits nothing and raises nothing (ROA-34). It sets the last-seen time of the ids in `fullAnswerIdsByUrl` for its URL to the time of the 304, as ROA-34 decided for those ids. An id that was missing from the last full answer keeps the time it was last present, so it is forgotten 7 days after that (R-TR-03).

Reading the ids from the stored body was rejected: a body over 512 kB, or one dropped by the store's limits, is not kept, and then the ids would be lost.

## 3. Reading the ids does not throw

The ids are read without `simplifyAlerts`, which throws on a body with no list of alerts or an alert without properties. Such a body gives no ids. Whether that poll emits or raises anything is not changed by this issue, as the issue leaves it open.

## 4. Keys of earlier versions

`fullAnswerIdsByUrl` is new. Until the next 200 or 203 of a URL it is empty for that URL, so a 304 after an upgrade moves no ids of that URL until its next full answer. The first 304 after an upgrade is conditional on a stored answer that was kept before the upgrade, so the ids of that answer are not known; this is a consequence the CHANGELOG notes.
