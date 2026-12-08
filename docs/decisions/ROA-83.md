# ROA-83: the alert trigger's items carry their source

The fault was in `poll` in `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`, which emitted the simplified alerts without a `source`. Acceptance tests are in `test/acceptance/ROA-83/`.

## 1. The source of a poll

Every item a poll emits gets the source of the answer that the poll has just received. It is built with `buildSource` from the answer's receipt time and headers, with the product `metalerts/2.0`, so `fromStore` is false and `revalidatedAt` null. A poll emits only from a 200 or 203 it received, so these values hold for every emitted item.

## 2. The warning

The source gets the warning of R-ER-10 through `withStatusWarning` when MET answered with 203, as the items of Weather Alert Get Many do. The sample of a manual run gets it too, from the status it is stored with, so a stored 203 gives the warning as it does for Get Many.

## 3. Each item has its own copy

Each emitted item holds its own copy of the source, so that a later change to one item does not change another.

## 4. Not changed

The sample of a manual run answered with 200 keeps the source it had. The other fields of an item are not changed.
