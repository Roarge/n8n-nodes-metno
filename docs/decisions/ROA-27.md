# ROA-27: Weather Alert Get reads one CAP file

Date: 2026-12-07

The reader is `nodes/MetNorwayWeather/cap.ts`, called from the main node's `execute`. The acceptance tests are in `test/acceptance/ROA-27/`.

## 1. Parameter name and text

The parameter that takes the alert id or CAP URL is named `alert`, displayed as `Alert ID or URL`. It is a required string, shown only for Weather Alert with Operation Get. Its placeholder is the recorded id of `ma-cap-first-alert`. Its description is short, and ROA-35 may reword it.

## 2. Reading the id or URL

A value that starts with `http://` or `https://`, or that contains `?`, is read as a URL, and only its `cap` query value is used. Any other query value is ignored. Any other value is taken as the id. The id must match letters, digits, `.`, `-` and `_`. A URL that does not parse, has no `cap` value, or has an empty one is refused, as is an empty id. A refusal throws a NodeOperationError before any request. The message text is ours, as the specification gives none.

## 3. Request

Get sends `GET /metalerts/2.0/current?cap=<id>` through the same spaced requester as the other resources. It has no `lang` and no other query value.

## 4. Stored CAP files

A CAP request is served from the store whatever its Expires (R-CA-10). Only a 200 or 203 answer with a non-empty body that reads as CAP is stored, so an unreadable or empty answer is never reused (R-CA-11). A CAP request is never sent with `If-Modified-Since`, because a stored file is never asked for again. The store key is the normalised URL, so the id and the URL form of an alert share one entry.

## 5. Reading the XML

The reader scans the text once, moving forward. It ignores namespace prefixes, decodes `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;` and numeric references (an unknown reference is left as it is), keeps CDATA literal and trims each element's text. Comments, processing instructions and the document type are skipped. An unclosed CDATA section or comment, an unclosed tag, a second root, or text outside the root gives "unreadable". A root that is not `alert` also gives "unreadable". Its linear scan makes a damaged body fail at once (criterion 14).

Missing elements are absent from the item, not null. The `info` list is absent when there is no `info` block, and `areaDesc` is absent when there is no `area/areaDesc`. The item's `xml` is the body as received, as a string.

## 6. Unreadable answers

A CAP body that does not read gives the existing unreadable-response error (`temporarily-unavailable`), in Simplified and Raw output alike. An empty body gives no items, as any empty answer does (R-OUT-10).

## 7. Source

Get items use the `metalerts/2.0` product, as Get Many does.
