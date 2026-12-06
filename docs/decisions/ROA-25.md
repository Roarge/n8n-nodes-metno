# ROA-25: a store of last responses and the next allowed request time

Date: 2026-12-06

Each workflow node keeps, in its own workflow static data, one entry for each normalised request URL. The entry is written after a 200 or 203 answer has passed the checks of the node, and is built and kept in `nodes/MetNorwayWeather/store.ts`. Nothing reads the store yet; ROA-26 serves from it and sends conditional requests.

## 1. Layout inside the static data

The entries are kept under the key `responses` of the node's static data (`getWorkflowStaticData('node')`), as an object that maps each normalised URL to its entry. `storedEntries(staticData)` returns one copy of each entry as an object, in no fixed order, and does not change its argument. The global static data is not used.

## 2. Entry fields

Each entry holds `url`, `body` (MET's body as parsed JSON, or text when the content type is not JSON), `status` (200 or 203), `lastModified`, `expires` and `date` (the raw header values as received, or null when absent), `fetchedAt` and `receivedAt` (both the receipt time, in milliseconds since 1970, taken from the transport), `revalidatedAt` (null, which ROA-26 sets) and `nextAllowedAt` (milliseconds since 1970). Every value is a JSON value, so the static data survives a save and a load.

## 3. Normalised URL

The URL is the request URL with its query parameters sorted by name, and with the empty ones left out. The coordinates are already rounded to four decimals by `prepareCoordinates`, so two spellings of one point share an entry (R-CA-02). The request settings that are not part of the request, such as Output, are not in the key.

## 4. Next allowed time

The next allowed time is the latest of three instants (R-CA-03): the receipt time plus `Expires` minus `Date`, the receipt time plus the product minimum, and the receipt time plus the five-minute floor. A missing or unreadable `Expires` or `Date` counts as zero for the first term, and a missing minimum counts as zero. A negative difference counts as no difference, which the floor then covers.

## 5. Product minimums

- Forecast: 30 minutes inside latitude 55.0 to 71.5 with longitude 4.0 to 20.0, or latitude 60.0 to 71.5 with longitude 20.0 to 31.5, and 3 hours elsewhere. The bounds are inclusive and are checked on the rounded coordinates (R-CA-04).
- Weather Alert Get Many: 10 minutes (R-CA-05).
- Every other product: no minimum, so the five-minute floor decides.

## 6. Which answers are stored

Only a 200 or 203 whose body is read and passes the checks of the node. A failing status, a redirect that is not followed, an HTML page, a body that cannot be read and a Tide table that cannot be read leave the entry as it was, and a URL whose first answer fails gets no entry (R-CA-11). A stored answer replaces every field of the previous entry for its URL.

## 7. Store is written before the items are made

The store is written once the answer is known to be readable, before the output items are built. An ocean answer on land therefore still gets its entry, because the answer itself is valid data.

## 8. Static data is saved by n8n

The acceptance tests save the static data after each run, failed or not. The specification notes that n8n's documentation does not say when static data is saved, and manual runs may start empty. That is left open, as the issue says. The store does not depend on it for correctness within one run.
