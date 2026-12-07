# ROA-75: operation values and an action label as section 2 gives them

Date: 2026-12-07

The node had three operation values and one action label that differ from section 2 and R-UI-01. The package is not published, so no saved workflow depends on them, and the values can change now.

## 1. The new values

Weather Alert Get Many takes `getAll`, Get Sun Events takes `getSunEvents` and Get Moon Events takes `getMoonEvents`. The Ocean Forecast Get action label is "Get an ocean forecast for a point at sea".

## 2. Where the product name is kept

The node maps `getSunEvents` to `sun` and `getMoonEvents` to `moon` where it builds the path `/sunrise/3.0/...` and chooses the simplifier. `simplifySunMoon` and its unit tests keep the MET product names `'sun' | 'moon'`, so the requests (R-SM-01) and the item shapes do not change.

## 3. Parameters

Every parameter whose `displayOptions` named the old values now names the new ones. Nothing else in those lists changes.
