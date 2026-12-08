# ROA-76: derived fields named only when held

- Under Selected Fields, `source.derived` lists only the derived fields the item still holds (`timeUtc` for Sun and Moon, `snapped` for Ocean Forecast). An item that holds none carries neither `derived` nor `derivedNote`. Reason: R-OUT-06 says an item holding a derived field lists it, and other items carry neither (R-OUT-03, R-OUT-06).
- The check is made on the picked item, so it uses the field keys the item really holds. Simplified output is unchanged, because its items always hold every derived field.
- The helpers `sunMoonItemSource` and `oceanItemSource` take the item as an optional second argument. Without it they name every derived field, as before.
- The rest of the source, including `warning` for a 203 answer, stays as it is.
