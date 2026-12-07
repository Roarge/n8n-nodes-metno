# ROA-16: Split alert awareness level and type into separate fields

Date: 2026-12-07

The fields are added by `awarenessFields` in `nodes/MetNorwayWeather/alerts.ts`, which `simplifyAlerts` merges into each simplified Weather Alert item (R-AL-05).

## 1. How a value is split

`awareness_level` is split at `; ` into three parts, and `awareness_type` into two. The first part of each must be one or more digits, and becomes a number (`awarenessLevel`, `awarenessTypeId`). The other parts are kept as MET sent them, in case and with hyphens (`awarenessColour`, `awarenessLevelName`, `awarenessTypeName`). MET's `awareness_level` and `awareness_type` stay in the item unchanged, as ROA-14 requires.

## 2. A value that does not split gives no fields

The issue and the specification leave open what happens when a value is missing or does not split into the expected parts, and no recorded alert has such a value. The item then gets none of the five fields, and no error is raised. This keeps a single odd alert from stopping a whole feed.

## 3. Scope

Only Weather Alert Get Many in Simplified output gets the fields. Raw output, Get Examples, and the alert trigger are not changed here; they come with ROA-33, ROA-34 and the Selected Fields work of ROA-32.
