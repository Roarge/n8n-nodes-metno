# ROA-27: Weather Alert Get, one CAP file read by a purpose-written reader

Date: 2026-12-07

## 1. Parameter for the id or URL

- Name `alertIdOrUrl`, display name `Alert ID or URL`, type `string`, default empty, shown for Resource Weather Alert and Operation Get. Its placeholder is `e.g. 2.49.0.1.578.0.261203220000.0847_1_0`. Its description says the id or the CAP URL that Get Many gives as `capUrl` is accepted, that only its `cap` value is used, and that a repeat is answered without a request. The description belongs with the others in ROA-35.
- Operation Get has the value `get`, the action label `Get a weather alert as CAP`.

## 2. Reading the input

- A text that starts with `http://` or `https://` is read as a URL, and its `cap` query value is the id. Other query values are not sent. A URL with no `cap` value is refused with an input error.
- Any other text is the id itself. Surrounding spaces are trimmed. The id must hold only letters, digits, `.`, `-` and `_` (R-AL-07). Anything else, and an empty text, is refused with an input error before any request.

## 3. Request and output

- The request is `GET /metalerts/2.0/current?cap=<id>`, through the same transport as the other resources.
- Output Simplified gives one item with `identifier`, `sent`, `status` and `msgType` as MET sent them, trimmed, and `info`, a list with one entry per `info` block in document order. Each entry holds `language`, `event`, `severity`, `certainty`, `onset`, `expires` and `headline` when MET sends the element, and `areaDesc`, the list of every `area/areaDesc` text in order.
- Choice: a scalar element that is missing is absent from the item, as R-AL-08 says. The lists `info` and `areaDesc` are always present, empty when there is nothing in them, rather than absent. The issue leaves this open.
- `xml` holds the whole body as text. Output Raw gives the same body as `data`, with `source`.
- Output is shared with Get Many: the option Output is shown for Get too, with its existing Simplified and Raw options. Its descriptions still speak of Get Many; ROA-35 owns the wording.

## 4. Reader

- `nodes/MetNorwayWeather/xml.ts` reads elements, text, CDATA and the five named entities with numeric references. Namespace prefixes are dropped from element names. Comments, processing instructions and declarations are skipped. The reader is written for CAP text (R-AL-09) because n8n's lint rules allow no XML parser.
- Choice: an element name is matched by its local name only, so the CAP namespace is not checked.

## 5. Store

- The CAP file goes into the node's store under its normalised URL, as every other answer does (ROA-25).
- A stored CAP file of Get is served with no request, whatever its `Expires`, for as long as the store keeps it (R-CA-10). No conditional request is sent for it, since a stored CAP file is never asked for again.
- The URL form and the id form of one alert share the normalised URL `…/metalerts/2.0/current?cap=<id>`, so both forms use the same stored file.
- Removing stored CAP files when room is needed is ROA-28.

## 6. Refused and unreadable answers

- A body with no `alert` element is not checked here, as the issue says it belongs to ROA-22. Until then the simplifier throws a plain error with the message "The answer from MET Norway has no alert element".
