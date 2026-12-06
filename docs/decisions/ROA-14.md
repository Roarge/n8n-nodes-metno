# ROA-14: Weather Alert Get Many with filters and simplified output

Date: 2026-12-05

Weather Alert is a second resource of the MET Norway Weather node, with the operation Get Many, which requests `/metalerts/2.0/current.json`. The request and the items are built in `nodes/MetNorwayWeather/alerts.ts`, and `execute` in the node sends the request through the same transport as Forecast.

## 1. Output defaults to Raw, as for Forecast

The Output parameter of Get Many offers Simplified and Raw, with Raw as the default. The specification gives Simplified as the default for every operation, but the issue leaves the default with ROA-32, and ROA-12 kept Raw for Forecast. Both operations therefore behave the same way until ROA-32 changes them.

## 2. Event and Geographic Domain

Event is free text, sent as entered, because MET's full list of event names is in its OpenAPI file, which could not be read while this change was made. The placeholder and the description give `gale` as an example, the name the recorded answers use.

Geographic Domain offers Any (no filter), Land (`land`) and Marine (`marine`). `marine` is the value of the recorded request, and `land` is the other domain MET's documentation names.

## 3. Risk Matrix Colour

Risk Matrix Colour offers Any (no filter), Yellow, Orange and Red, sent in lower case as R-AL-01 requires. The recorded answers show `Yellow`. The list of three colours was chosen from the colours of the recorded alerts and not checked against MET's OpenAPI file, which could not be read while this change was made. Its values should be checked against that file before release.

## 4. County is sent as entered

County is sent as the user typed it, without the padding of R-AL-02, because the issue says this issue sends County as entered and the two-digit rule belongs to ROA-15. The only change is that surrounding spaces are removed. An empty County is not sent.

## 5. Latitude and Longitude

When either is given, both go into the query through the rounding of ROA-9 (`prepareCoordinates`). A value given without the other is refused by that function with an input error naming the parameter. ROA-15 owns the rule for that case.

## 6. Language and its description

Language offers English (`en`, the default) and Norwegian (`no`). Its description says that English text spells Norwegian letters out and gives Frøya as Froeya and Rørvik as Roervik, as R-LG-02 requires.

## 7. What a simplified item holds

Each item holds every property of the feature except `resources`, `altitude_above_sea_level` and `ceiling_above_sea_level` (R-AL-04, R-AL-06). The properties keep MET's values, arrays included. The item also holds:

- `lang`, copied from the top level of the answer;
- `intervalStart` and `intervalEnd`, copied from `when.interval`;
- `capUrl`, the `uri` of the first resource with the mimeType `application/xml`;
- `geometry`, the feature's geometry, only when Include Geometry is on (R-OUT-11).

The feature's own `type` (`Feature`) is not kept. The `type` of the item is the alert's `type` property (`Update`), as the acceptance test requires.

When a feature has no `application/xml` resource, the item has no `capUrl`. The specification does not say what the field holds then, and nothing is invented.

Each item also carries `source` with the attribution and licence, as the simplified Forecast items do (R-OUT-05). The rest of `source` is ROA-13.

## 8. Empty answers

A 200 answer with no features gives no items in Simplified output (R-OUT-10). In Raw output it gives one item with `data`, as for any other Raw answer. Empty bodies in general are ROA-32.

## 9. Include Geometry is offered in both output modes

Include Geometry is shown for Get Many whatever the Output. It changes only Simplified items, because Raw already holds the whole answer.

## 10. Requests

Get Many sends one request for each item, through `createMetRequester` as Forecast does, so the spacing of R-REQ-04 is kept within an item only. Sharing one requester across the items of an execution is left to the work on the request rules.
