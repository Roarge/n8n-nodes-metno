# ROA-11: the MET Norway Weather node with Forecast Get and raw output

Date: 2026-12-04

The node is `MetNorwayWeather` in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`, with display name MET Norway Weather and name `metNorwayWeather`. It is listed in `n8n.nodes`, and `n8n.strict` is true with the default `eslint.config.mjs` (R-REL-03).

## 1. Output offers Raw only, and Raw is the default

The specification (section 7, R-OUT-01) gives Output three modes, with Simplified as the default. The issue leaves Simplified to ROA-12 and Selected Fields and the default change to ROA-32, and says that until ROA-12 lands only Raw is required. The Output parameter therefore offers the single option Raw, with value `raw`, and Raw is its default. Offering Simplified or Selected Fields now would show options that do nothing.

## 2. Latitude, Longitude and Altitude are text fields

They have type `string`, with an empty default. The coordinate and altitude checks of ROA-9 and ROA-10 accept dot-decimal text, and a text field passes what the user typed to them unchanged, so a value such as `12,5` is refused with the message those checks give. An empty Altitude is the default, and nothing is sent for it. The issue fixes no types, and the acceptance steps accept text.

## 3. Detail

Options Compact (`compact`, the default) and Complete (`complete`). The request path is `/locationforecast/2.0/<detail>` (R-FC-01).

## 4. Query and request

The query is `lat=<latitude>&lon=<longitude>`, followed by `&altitude=<altitude>` only when an Altitude is given. The request goes through `createMetRequester` in `transport.ts`, with n8n's `httpRequestWithAuthentication` and the credential type `metNorwayWeatherApi`, so the credential's `authenticate` also runs. The Contact is checked with `getContact` before the request for each input item (R-ID-07).

## 5. Output item

Each input item gives one item with `json.data`, MET's body as parsed JSON, and `json.source`. The body is the one `transport.ts` reads. A status other than 200 or 203 stops the node with the message `MET Norway answered with status <code>`, with the item index. The messages for MET's failing statuses are ROA-21.

## 6. source holds only attribution and licence

`source` holds `attribution`, `Data from MET Norway`, and `licenceUrl`, `https://api.met.no/license_data.html` (R-OUT-05). AGENTS.md asks for the credit wherever the node presents the data. The rest of `source` (`fetchedAt`, `expires` and the others of R-OUT-04) is ROA-13.

## 7. pairedItem is set

Strict lint requires `pairedItem` on each output item (`@n8n/community-nodes/missing-paired-item`). It is set to the input item's index. The issue puts the wider pairing rules, with continue on fail, in ROA-32.

## 8. Node description choices

- `usableAsTool` is true, because strict lint asks for the property and the operation is a plain read. The descriptions for AI agents are ROA-35.
- The node has the icon `file:metNorwayWeather.svg`, a generic cloud. Strict lint accepts a node icon only as a file, and the file is the one thing this issue needs from ROA-37. The lint warns that a single file should be given as `{ light, dark }`. ROA-37 owns that change and any other icon work.
- The Resource field has the single option Forecast, and the Operation field the single option Get with the action label `Get a forecast for a location` (R-UI-01).
- Parameter descriptions and placeholders follow R-UI-02, with the placeholder starting with "e.g.".

## 9. eslint.config.mjs

It is the unchanged default of `@n8n/node-cli`, as the acceptance test requires. The temporary exception of decision 6 in `docs/decisions.md` ends with this change, as that entry says.
