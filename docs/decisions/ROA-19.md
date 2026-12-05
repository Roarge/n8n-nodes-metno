# ROA-19: timeUtc on Sun and Moon items and the moon phase in both forms

Date: 2026-12-05

Each Sun and Moon item with a time gets `timeUtc`, the same instant in UTC with seconds. Each moon item gets `moonphase` as a number of degrees. The conversion is `timeToUtc` and the phase reader is `moonphaseOf`, both in `nodes/MetNorwayWeather/sunMoon.ts`. The derived marking is `sunMoonSource` in `nodes/MetNorwayWeather/source.ts`, set in `execute` for Simplified output.

## 1. timeUtc is computed from the local time and its offset

MET's `time` is read as a date, a time with hours and minutes, optional seconds, and an offset of `±HH:MM` or `Z`. The offset is subtracted to give the instant, which is written as `YYYY-MM-DDTHH:MM:SSZ` with seconds and without fractions. Examples: `2026-12-04T09:22+01:00` gives `2026-12-04T08:22:00Z`, and `2026-12-04T22:15-10:00` gives `2026-12-05T08:15:00Z`, which crosses midnight. Arithmetic is on the instant, so the date changes where it must. The conversion does not use `Date.parse` for the offset-less text, which would read it as local time.

## 2. A time the node cannot convert gives timeUtc null

A time that is not in the form above, or that is not a real date, gives `timeUtc: null` and keeps `time` unchanged. The issue does not say what to do here, and no answer MET sent in the recordings has such a time. Null is the value the item already uses for a missing time.

## 3. The derived marking is on every Sun and Moon item

Every Simplified Sun and Moon item holds the key `timeUtc`, either as a computed value or as null (R-SM-04). R-OUT-06 asks that an item holding a derived field lists it, so every such item carries `source.derived` equal to `["timeUtc"]` and the `derivedNote` text the issue gives. The reading "only items with a non-null timeUtc" was rejected, because it would make the marking depend on the data, and the null is also the node's own value.

Raw output is not changed. It keeps MET's body as sent, has no `timeUtc`, and its `source` keeps the credit alone.

Each item has its own copy of the `source` block, as ROA-13 decision 5 asks, so a `derived` array is not shared between items.

## 4. The moon phase is read from a bare number or from an object with value

MET's documentation gives `moonphase` as `{"value": 288.54}`, and MET sends a bare number such as `302.98`. Both forms give a number of degrees, on every moon item. A finite number is used as it is. A numeric string, a non-finite value, or any other form gives no `moonphase` key. The issue does not say what a moon item holds in that case, so it is left out, as R-OUT-09 says for a value MET does not send, rather than null.

## 5. Sun items get no moonphase

`moonphase` is added to the moon operation only, since the issue says Sun items are not required to carry it.

## 6. Raw output keeps MET's form

Raw output is MET's body as sent (ROA-11), so `moonphase` stays in the form MET sent there.
