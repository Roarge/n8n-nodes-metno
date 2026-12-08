# ROA-85: the store's limits keep the bodies they should

## 1. A 304 counts as use

A 304 that revalidates a stored body sets its `usedAt` to the time of the 304, in `revalidatedEntry`, so that the body served after it is the most recently used (R-CA-12). This follows section 4 of `ROA-28.md`, which says that `usedAt` moves to the current time whenever a stored body is served.

## 2. The limit of 200 URLs removes timing without a body first

This reverses section 5 of `ROA-28.md`, "Timing for at most 200 URLs", which removed the entry with the oldest `receivedAt`, body and all. Now, above 200 entries, the entries without a body go first, the one received longest ago first. An entry with a body goes only when no entry without one is left, in the order of R-CA-12, with CAP files last. The reason is that a stored body is served for as long as it is kept (R-CA-10), so it must not be removed to make room for timing. Since the store keeps at most 20 bodies, the limit of 200 never removes a body in practice.

## 3. Entries stored before the limits are measured

An entry with no `bodyBytes` gets the size `bodySize` gives its body, and an entry with no `usedAt` counts as used at its `receivedAt`. These values are filled in when the store next writes, so the older entries are changed only by the change that stores them. A body over 512 kB in such an entry is dropped by the same rule as any other. The fields are not written into the static data on read, so `storedEntries` and `storedEntry` still return what was stored.
