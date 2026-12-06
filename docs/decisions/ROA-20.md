# ROA-20: Text Forecast Get

Date: 2026-12-05

The resource is `textForecast` with the display name Text Forecast, and its operation Get has the action label `Get a text forecast for an area`. The code is in `nodes/MetNorwayWeather/textForecast.ts` and in the node.

## 1. Forecast Type values and default

The Forecast Type options are named as the issue gives them, and their values are `landOverview`, `coast`, `sea`, `seaWmo` and `severeWeatherOutlook`, so no language is part of a value. The default is Land Overview. The issue does not name a default, and Land Overview is the one option that needs no Language. The default Language and its note belong to ROA-35.

## 2. Language is a parameter of its own, shown for Coast and Sea

Language has the values `en` and `no`, is shown only when Forecast Type is Coast or Sea, and defaults to `en`. The Land Overview, Sea in WMO Terms and Severe Weather Outlook requests send no language, so no Language is read for them.

## 3. Action label without a capital in the middle

The specification's action label, "Get a text forecast for Norwegian areas", puts a capital in the middle of the sentence on "Norwegian", and the strict lint rule for sentence case refuses that. The label is `Get a text forecast for an area` instead. The specification (section 2) should be changed by its owner to match.

## 4. Include Geometry is shown whatever the Forecast Type and Output

It is a boolean, default false, shown for Resource Text Forecast and Operation Get. The acceptance test reads it with Output at its default Raw, so it cannot depend on Output. Raw output ignores it, as it keeps MET's answer unchanged.

## 5. Simplified item

Each item holds the top-level fields of the collection except `type` and `features`, then `intervalStart` and `intervalEnd` from `when.interval` (each added only when MET sends it), then every property of the feature as sent. Properties win over the top-level fields and the intervals if a name repeats, which MET's responses do not do. The geometry is added last, only when Include Geometry is on. A collection with no feature list gives no items, as R-OUT-10 says for a response with no features.

## 6. Source product

The product in `source` is `textforecast/3.0`, as R-OUT-04 gives a product name for each source. The items of a Text Forecast carry the same source block as the Forecast items.
