# ROA-20: Text Forecast operation

Date: 2026-12-05

The Text Forecast resource with the operation Get. The request code is in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`, the file name and the simplified items in `nodes/MetNorwayWeather/textForecast.ts`.

## 1. Forecast Type has five options, with values of its own

The options are Coast, Land Overview, Sea, Sea in WMO Terms and Severe Weather Outlook, in alphabetical order because the n8n linter requires it. Their values are `coast`, `landOverview`, `sea`, `seaWmo` and `severeWeatherOutlook`. The language is a parameter of its own (see 2), so the five options hold no language.

## 2. Language is shown for Coast and Sea, with English as the default

Language is a parameter named `language`, shown only when Forecast Type is Coast or Sea. Its options are English (`en`) and Norwegian (`no`). The default is English, because R-LG-03 asks for English for Coast and Sea. The issue leaves the default to ROA-35, which owns the description notes; the value is set here so that the parameter has one.

## 3. Forecast Type defaults to Land Overview

The issue leaves the default open. Land Overview is the first option in the issue's list and needs no language choice, so the node works with the default Language left unset.

## 4. Include Geometry is shown for every Forecast Type

Include Geometry is a boolean named `includeGeometry`, default false, shown for Resource Text Forecast and Operation Get whatever the Forecast Type and the Output. It has an effect only in Simplified output, and the description says so. Showing it for every type keeps the parameter the same for all types, as the acceptance test reads it with the default type.

## 5. Each item holds the feature properties, the interval and the collection fields

An item is built in this order, and a later entry wins on a name clash: the top-level fields of the collection other than `type` and `features`, the properties of its feature as MET sent them, `intervalStart` and `intervalEnd` from `when.interval`, `geometry` when Include Geometry is on, and `source`. Property names are not renamed. The `name`, `forecasttype` and `text` names of MET's format page are not added, because the responses do not carry them (R-TX-02). When `when.interval` is missing, `intervalStart` and `intervalEnd` are null, as for Sun and Moon (ROA-18).

## 6. Each item carries the attribution and licence in source

As for the other simplified outputs (ROA-12, ROA-18), `source` holds `attribution` and `licenceUrl`.

## 7. Answers with no features follow the common rule for now

An answer with an empty `features` list gives no items in Simplified output and one item in Raw output, as Raw gives for every resource. What R-OUT-10 asks for such an answer, and the handling of responses with no features, belong to ROA-32, as the issue says.

## 8. Two step files resolve clashes between frozen acceptance tests

The acceptance tests of ROA-18 and ROA-20 define the same step texts, and a few generic texts of ROA-18 match the texts of ROA-20. QuickPickle stops a scenario whose step matches two definitions of equal priority, so no scenario using these texts could run. The three files `features/steps/request-and-output-counts.steps.mts`, `features/steps/text-forecast-answers.steps.mts` and `features/steps/text-forecast-items.steps.mts` each define the clashing texts with priority 1, which QuickPickle prefers. They do the checks that the frozen definitions do, and the frozen files are not changed. The clashes should be removed when the test author renames or narrows those steps.
