# ROA-12: simplified Forecast output with one item per time step

Date: 2026-12-04

With Output set to Simplified, Forecast Get gives one item per time step. The flattening is in `nodes/MetNorwayWeather/simplify.ts`, and the node calls it from `execute`.

## 1. Simplified is offered first, and Raw stays the default

The Output parameter now offers Simplified, with value `simplified`, before Raw. The issue puts the Output default with ROA-32, so Raw remains the default here. The Selected Fields option is not added, as ROA-32 owns it.

## 2. Latitude, longitude and altitude come from the geometry

They are read from `geometry.coordinates` of the answer, as R-FC-02 says, and not from the request. MET gives them as `[longitude, latitude, altitude]`. When the geometry has no third coordinate, the item has no `altitude`, so nothing is sent that MET did not send. `updated_at` is copied from `properties.meta` when MET gives it.

## 3. Units are found by the last segment of a value's path

A value's unit is the `meta.units` entry for its last path segment, as R-OUT-08 says, so `next_6_hours_precipitation_amount` takes the unit of `precipitation_amount`. A value with no entry gets no `units` entry. The lookup checks that the name is an own property, so a value named like an object property gets no unit by accident. The frame fields (`time`, `latitude`, `longitude`, `altitude`, `updated_at`) have no `units` entries.

## 4. Names drop data, instant, details and summary, and keep MET's values

Arrays, and any value that is not an object, are kept as MET sent them. An empty object contributes no field, so an empty `next_12_hours.details` gives only its symbol code. A `null` that MET sends is passed on unchanged, because the issue leaves nulls inside a time step open.

## 5. Each simplified item keeps the attribution and licence in source

`source` holds the same `attribution` and `licenceUrl` as a Raw item, so the credit goes with every item (AGENTS.md). The other fields of `source` are ROA-13.

## 6. An answer without its geometry or time series stops the node

A missing geometry, coordinates or `properties.timeseries` gives an error that names what is missing. An empty time series gives no items, which is the rule R-OUT-10 states for Simplified. How the node reports empty answers and failed items more fully is ROA-32.
