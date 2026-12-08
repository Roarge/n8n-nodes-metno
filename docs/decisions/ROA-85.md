# ROA-85: the store's limits drop bodies in the right order and measure older entries

The store is `nodes/MetNorwayWeather/store.ts`, and a 304 is handled in `MetNorwayWeather.node.ts`. Its acceptance tests are in `test/acceptance/ROA-85/`.

## 1. A 304 counts as use

`revalidatedEntry` sets `usedAt` to the receipt time of the 304, because the 304 serves the stored body at that time. The body is then not removed before a body served later, as R-CA-12 and section 4 of ROA-28 say.

## 2. The limit of 200 URLs removes timing without a body first

While more than 200 URLs have an entry, the entry without a body and with the oldest `receivedAt` goes. Only when no entry without a body is left does the order of R-CA-12 decide, with a CAP file last. A stored CAP file therefore keeps its body while entries without one exist. Since at most 20 bodies are kept, the limit of 200 never removes a kept body in practice.

This narrows section 5 of ROA-28, "Timing for at most 200 URLs" in `docs/decisions/ROA-28.md`, which removed the entry with the oldest `receivedAt` whatever it held. The reason is R-CA-13 with R-CA-12: the timing of a body is removed before the body, so a body that is still kept is not lost to the count of URLs.

## 3. Entries stored before the limits are measured

An entry without `bodyBytes` gets the size `bodySize` gives a new body, and an entry without `usedAt` counts as used at its `receivedAt`. This is done each time the limits are applied, so the values are written back into the static data by the next store. A missing `bodyBytes` would otherwise make the total `NaN`, and a missing `usedAt` would make the order depend on the order of the static data.

## 4. Choices left open

- The older entries are completed when the limits next run, not when the node first reads them. Nothing else reads these two fields.
- A body over 512 kB in an entry without `bodyBytes` is dropped by the same rule as any other body, though the acceptance tests do not try it.
