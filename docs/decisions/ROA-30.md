# ROA-30: the Air Quality Get operation

Date: 2026-12-05

Air Quality is a resource of the node with the operation Get. Its code is in `nodes/MetNorwayWeather/airQuality.ts` (the coverage and product, the query, the simplified items and the 400 error) and in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts` (the parameters and the request). The acceptance tests are in `test/acceptance/ROA-30/`, and the unit tests are in `test/air-quality.test.mts`.

## 1. The resource and operation values

The Resource option is named `Air Quality` with the value `airQuality`, as R-UI-01 gives, and is placed first so the list stays in alphabetical order. Its Operation is named `Get` with the value `get`, and its action label is "Get an air quality forecast for a location", as section 2 of the specification gives.

## 2. The operation description

The description says that MET states that the availability and content of this product may change without notice, which is the sentence R-AQ-02 asks for. The statement that location names and paths are Norwegian text is left to ROA-35, as the issue says.

## 3. Location Type, Area Class, Station and Variable

- Location Type is an options parameter named `locationType` with the options Coordinates (`coordinates`, the default) and Station (`station`).
- The area class parameter is named `areaClass` and displayed as "Area Class". It is an options parameter whose values are `grunnkrets` (the default), `fylke`, `kommune` and `delomrade`. It is shown only for Coordinates, since MET takes it with a point and not with a station.
- Station is a text parameter named `station`, shown only for Station. An empty Station, after trimming, is refused before any request with an input error. The issue does not say what an empty Station does, so this choice is made here.
- Variable is a text parameter named `variable`, shown for both location types. Its default is empty, and an empty Variable sends no `filter_vars`. The issue does not list MET's variables, which run to dozens and change, so the node takes the name as typed and does not offer a choice of names.

## 4. Latitude and Longitude for Air Quality

Air Quality has its own Latitude and Longitude parameters, with the same names, types and descriptions as the others, shown for Coordinates only. The existing ones are not shown for Air Quality, so that a station gets no coordinates and a parameter is never shown twice.

## 5. The query

A point sends `lat`, `lon` and `areaclass`, with the coordinates rounded as for the other resources. A station sends `station` alone. The Variable is added as `filter_vars` only when it is not empty. Station and Variable are percent-encoded. No `reftime` or `show` is sent, as the issue and section 8.8 say.

## 6. The simplified items

Each entry of `data.time` gives one item, in MET's order, with `from`, `to` and `reftime` (from `meta.reftime`, since the entries have none). Each variable is an item field under its own name, holding its `value`, and `units` holds the unit of each variable that has one. `reasonVariables` and `reasonSources` are copied from `reason` only when the entry has a reason. The recorded daily entries have no `reason` key at all, though the issue and the specification say it is null, so an absent reason is treated like a null one. The location fields come from `meta.location`, with `latitude` and `longitude` converted from MET's strings to numbers. Each item carries `source` with the product `airqualityforecast/0.1`, as the other resources do (R-OUT-04).

## 7. A 400 outside Norway, and other 400 details

A 400 whose JSON body has a `detail` text is handled by the Air Quality mapping. A detail that starts with `unknown location` gives the message "The location is outside the area covered by Air Quality", the failure cause `configuration-invalid` (R-ER-04), and the description `<detail>. Air Quality covers Norway.` Any other detail gives the message of R-ER-01, "MET Norway did not accept the request parameters", the same cause, and the detail itself as the description. The issue does not settle the message and cause for other details, so this choice is made here, following R-ER-01. A 400 without such a detail, and every other status, goes to the general mapping of ROA-21. The 422 coverage for Air Quality is Norway.

## 8. Not done here

`reftime` and `show=metadata` are not offered. Selected Fields, Continue On Fail and responses with an empty `data.time` belong to ROA-32.
