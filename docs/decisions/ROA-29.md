# ROA-29: the Tide Get operation

Date: 2026-12-05

Tide is a resource of the node with the operation Get. Its code is in `nodes/MetNorwayWeather/tide.ts` (the Harbour, the request path, the reading of MET's table and the error for an unreadable table) and in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts` (the parameters and the request). The acceptance tests are in `test/acceptance/ROA-29/`, and the unit tests are in `test/nodes/MetNorwayWeather/tide.test.mts`.

## 1. The resource and operation values

The Resource option is named `Tide` with the value `tide`, placed after Sun and Moon so the list stays in alphabetical order. Its Operation is named `Get` with the value `get`, and its action label is "Get a tide forecast for a harbour", as section 2 of the specification gives.

## 2. Harbour is a required text parameter with no description

The parameter is named `harbour`, is a string, and is required. It has no description and no placeholder, because the Harbour description and its example belong to ROA-35. An empty Harbour, after trimming, is refused before any request with an input error that asks for a name such as Oslo or Bodø. The issue does not say what an empty Harbour does, so this choice is made here.

## 3. The Harbour is not checked against MET's list

As the issue and section 8.7 say, the node does not check the Harbour before it sends it, because MET's list changes without notice. An unknown name reaches MET, and MET's 400 explains the failure with its list of harbours, which R-ER-01 puts into the description.

## 4. An unreadable table is an error in both outputs

R-ER-09 names a body that fails R-TD-05 for Tide without any condition on the output. The check therefore runs before the output is built, so Raw output also fails with the error for an unreadable table, rather than passing text that the node cannot read. A readable table gives the same Raw item as before, with MET's text as `data`.

## 5. What makes a table unreadable

Beyond the two cases of R-TD-05, the node treats the table as unreadable when:

- the body is not text;
- there is no line starting with `=====`, or the line after it is empty once trimmed;
- there is no `SIST OPPDATERT` line giving a real UTC date and time;
- there is no data row after the column heading line;
- a data row holds a time that is not a real UTC time, for example month 13, 31 February, or a fractional minute.

The reason is the issue's wish for an error rather than wrong numbers: without the harbour or the update time, the items would carry wrong or missing fields, and a row with an impossible time would give a time that is not true.

## 6. Lines that are not data rows are skipped

After the column heading line, a line with 13 whitespace-separated numeric tokens is a data row, and every other line is skipped without an error. This is what lets a body that ends inside a row (criterion 5) give the rows before it. The heading line itself is found by its 13 tokens, so the data rows are read only after it.

## 7. Negative zero is read as zero

A value is read with `Number`, and a result of zero, including `-0`, is returned as the positive zero. So `-0.00` gives a total of 0 (R-TD-03).

## 8. Tide items carry the full source

R-OUT-04 asks for `source` with the receipt time, the expiry and the last-modified time on every item. A Tide item therefore gets the same `source` as a Forecast or Ocean Forecast item, with the product `tidalwater/1.1` and the credit (R-OUT-05). A Tide item has no derived field, so its source has neither `derived` nor `derivedNote` (R-OUT-06). Sun and Moon and Nowcast items keep the credit alone, as their own issues decided; this choice does not change them.

## 9. Latitude and Longitude are read only where they are used

Tide has no Latitude or Longitude parameter, so the node reads them through a function, `coordinatesOf`, that the resources which take them call. Before this change they were read for every request, which would have failed for Tide.

## 10. The fields and the units of an item

Each item holds `time`, `harbour`, `lastUpdated`, the eight numeric fields, `units` and `source`. `harbour` is the trimmed line after the `=====` line as MET writes it (`OSLO`), not lower-cased. `units` is a new object for each item, giving `m` for each of the eight numeric fields. `time` is built from the first five tokens of the row, zero-padded, with seconds `00`.

## 11. The Output description names Tide

The description of the Simplified option now also names Tide, as one item per row of the table. The Output parameter is shown for Tide Get, as it is for the other resources.
