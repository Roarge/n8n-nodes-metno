# ROA-34: conditional polls, failed polls and samples of the alert trigger

Date: 2026-12-07

The trigger is `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`. Get Examples is in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`, with its path in `alertExamplePath` in `nodes/MetNorwayWeather/alerts.ts`. The acceptance tests are in `test/acceptance/ROA-34/`.

## 1. Feed polls keep the Last-Modified of the last answer

The trigger stores the raw `Last-Modified` of each 200 or 203 feed answer as `feedLastModified` in its static data, and sends it as `If-Modified-Since` on the next poll. An answer without `Last-Modified` clears it, so the next poll sends no header. The feed does not use the response store, so its 10-minute floor and its ids stay as ROA-33 has them.

## 2. A 304 means no new alerts, and its ids count as seen now

A 304 to a conditional poll emits nothing and raises nothing. The issue leaves open whether it counts as the stored ids being present again for the 7-day rule of R-TR-03. The choice here is yes: a 304 says the feed is unchanged since the stored answer, so every stored id is still in force, and each one's last-seen time becomes the time of the 304. This keeps a long run of 304 answers from forgetting ids whose alerts are still in force. A 304 without a conditional request is still a status error.

## 3. Failed polls

A failed poll uses the error that ROA-33 already raises, and leaves the stored ids and `feedLastModified` unchanged. The 10-minute floor still counts it, as ROA-33 has it.

## 4. Manual runs

A run with `getMode()` `'manual'` requests `example.json` with only `lang` set to the trigger's Language. It does not read the 10-minute floor of the feed, does not change `lastRequestAt`, and does not store ids. Its answer is kept in the node's store under the normalised URL of that request (ROA-25), with the 10-minute minimum of R-CA-05. A repeat before the next allowed time is answered from the store with `source.fromStore` true. A 304 revalidates the stored entry as ROA-26 does. The item is the first feature of the answer, in the Get Many shape, with `sample` set to true and a `source`. When the answer has no features, the manual run gives no item; the issue does not say what it should give.

## 5. Get Examples

Weather Alert has the operation Get Examples, which requests the same example path as the trigger's manual run. Its only parameter is Language, and Output applies as for Get Many. Items are simplified in Get Many's shape, with no geometry, since Include Geometry is left to ROA-14. Its requests follow the store and the 10-minute minimum like the trigger's manual run.

## 6. Static data across manual runs

The manual run reads and writes the store in the static data of the trigger, as the scenarios assume. Whether n8n keeps static data after a manual run is the open question of section 16 of the specification; the code does not depend on it for correctness within one run.
