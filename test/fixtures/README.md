# Recorded responses

Real responses from the MET Norway Weather API at https://api.met.no, recorded on 3 December 2026.
Data from MET Norway, under the NLOD 2.0 and CC BY 4.0 licences (https://api.met.no/license_data.html).

Each response has two files in the folder of its product: the body exactly as received after
decompression, and a `.meta.json` file with the same base name. The meta file holds the request
(`method`, `path`, `headers`, `time_utc`), the response `status` and a selection of response
`headers` with lower-case names, and `conditional_source`, which names the earlier response whose
`last-modified` value was sent as `If-Modified-Since`. A body file can be empty.

They were recorded one request at a time with an identifying User-Agent, inside MET's terms of
service. The User-Agent is not stored. Tests read these files and never call the live API.
Pull requests do not change this folder.

No response with status 403, 429 or 5xx was recorded. A test that needs one describes it.

| File | Status | Bytes | Request | What it shows |
|---|---|---|---|---|
| `airqualityforecast/aq-point-bergen.json` | 200 | 125657 | `/airqualityforecast/0.1/?lat=60.3913&lon=5.3221&areaclass=grunnkrets` | Point query |
| `airqualityforecast/aq-point-tokyo.json` | 400 | 49 | `/airqualityforecast/0.1/?lat=35.6762&lon=139.6503&areaclass=grunnkrets` | Outside Norway, expect JSON 400 |
| `airqualityforecast/aq-reftimes.json` | 200 | 681 | `/airqualityforecast/0.1/reftimes` | Reference times |
| `locationforecast/lf-compact-bergen-ims.json` | 200 | 37838 | `/locationforecast/2.0/compact?lat=60.3913&lon=5.3221&altitude=12` | If-Modified-Since repeat (sent `If-Modified-Since: Thu, 03 Dec 2026 21:18:28 GMT`) |
| `locationforecast/lf-compact-bergen.json` | 200 | 35231 | `/locationforecast/2.0/compact?lat=60.3913&lon=5.3221&altitude=12` | Nordic compact |
| `locationforecast/lf-compact-lat91.txt` | 400 | 117 | `/locationforecast/2.0/compact?lat=91&lon=5.3221` | Invalid latitude, expect 400 |
| `locationforecast/lf-compact-nolat.txt` | 400 | 112 | `/locationforecast/2.0/compact?lon=5.3221` | Missing latitude, expect 400 |
| `locationforecast/lf-complete-bergen.json` | 200 | 88260 | `/locationforecast/2.0/complete?lat=60.3913&lon=5.3221&altitude=12` | Nordic complete |
| `locationforecast/lf-complete-tokyo.json` | 200 | 62078 | `/locationforecast/2.0/complete?lat=35.6762&lon=139.6503` | Outside the Nordic area, shows absent variables |
| `locationforecast/lf-status.json` | 200 | 44 | `/locationforecast/2.0/status.json` | Model status |
| `locationforecast/lf-unknown-endpoint.body` | 302 | 0 | `/locationforecast/2.0/hourly?lat=60.3913&lon=5.3221` | Unknown endpoint, expect 302 not followed |
| `metalerts/ma-cap-first-alert.xml` | 200 | 5213 | `/metalerts/2.0/current?cap=2.49.0.1.578.0.261203220000.0847_1_0` | CAP XML of the first alert in ma-current-en |
| `metalerts/ma-current-county99.json` | 200 | 95 | `/metalerts/2.0/current.json?county=99` | Invalid county, expect 400 |
| `metalerts/ma-current-en-bergen.json` | 200 | 95 | `/metalerts/2.0/current.json?lat=60.3913&lon=5.3221&lang=en` | Point filter |
| `metalerts/ma-current-en-county46.json` | 200 | 95 | `/metalerts/2.0/current.json?lang=en&county=46` | County filter |
| `metalerts/ma-current-en-marine.json` | 200 | 48686 | `/metalerts/2.0/current.json?lang=en&geographicDomain=marine` | Marine filter |
| `metalerts/ma-current-en.json` | 200 | 63045 | `/metalerts/2.0/current.json?lang=en` | English alerts |
| `metalerts/ma-current-nofilter-ims.json` | 200 | 61430 | `/metalerts/2.0/current.json` | If-Modified-Since repeat (sent `If-Modified-Since: Thu, 03 Dec 2026 21:18:33 GMT`) |
| `metalerts/ma-current-nofilter.json` | 200 | 52977 | `/metalerts/2.0/current.json` | No parameters |
| `metalerts/ma-example-en.json` | 200 | 21008 | `/metalerts/2.0/example.json?lang=en` | Example alerts |
| `nowcast/nc-complete-bergen-ims.json` | 200 | 2786 | `/nowcast/2.0/complete?lat=60.3913&lon=5.3221` | If-Modified-Since repeat (sent `If-Modified-Since: Thu, 03 Dec 2026 21:16:54 GMT`) |
| `nowcast/nc-complete-bergen.json` | 200 | 2786 | `/nowcast/2.0/complete?lat=60.3913&lon=5.3221` | Nordic nowcast |
| `nowcast/nc-complete-tokyo.txt` | 422 | 236 | `/nowcast/2.0/complete?lat=35.6762&lon=139.6503` | Outside coverage, expect 422 |
| `oceanforecast/of-complete-inland.json` | 200 | 198 | `/oceanforecast/2.0/complete?lat=61.5&lon=9.5` | Inland point, expect 200 with meta.error |
| `oceanforecast/of-complete-outside.txt` | 422 | 237 | `/oceanforecast/2.0/complete?lat=1&lon=1` | Outside model area, expect 422 |
| `oceanforecast/of-complete-sea.json` | 200 | 42368 | `/oceanforecast/2.0/complete?lat=60.4&lon=4.5` | Sea point west of Bergen |
| `subseasonal/ss-complete-bergen.json` | 200 | 19935 | `/subseasonal/1.0/complete?lat=60.3913&lon=5.3221&altitude=12` | Subseasonal Nordic |
| `subseasonal/ss-complete-tokyo.txt` | 422 | 240 | `/subseasonal/1.0/complete?lat=35.6762&lon=139.6503` | Subseasonal outside Nordic, status unknown beforehand |
| `sunrise/sr-moon-bergen-winter.json` | 200 | 576 | `/sunrise/3.0/moon?lat=60.3913&lon=5.3221&date=2026-12-04&offset=%2B01:00` | Moon |
| `sunrise/sr-moon-longyearbyen-winter.json` | 200 | 575 | `/sunrise/3.0/moon?lat=78.2232&lon=15.6267&date=2026-12-04` | Moon at high latitude |
| `sunrise/sr-sun-bergen-summer.json` | 200 | 557 | `/sunrise/3.0/sun?lat=60.3913&lon=5.3221&date=2026-06-21&offset=%2B02:00` | Midsummer |
| `sunrise/sr-sun-bergen-winter.json` | 200 | 558 | `/sunrise/3.0/sun?lat=60.3913&lon=5.3221&date=2026-12-04&offset=%2B01:00` | Sun, plus sign encoded |
| `sunrise/sr-sun-longyearbyen-winter.json` | 200 | 518 | `/sunrise/3.0/sun?lat=78.2232&lon=15.6267&date=2026-12-04` | Polar night, null events |
| `textforecast/tf-available.json` | 200 | 832 | `/textforecast/3.0/available.json` | Forecast types on offer |
| `textforecast/tf-coast-en.json` | 200 | 38800 | `/textforecast/3.0/coast_en.json` | Coast forecast in English, listed in tf-available |
| `textforecast/tf-landoverview-ims.json` | 304 | 0 | `/textforecast/3.0/landoverview.json` | If-Modified-Since repeat (sent `If-Modified-Since: Thu, 03 Dec 2026 21:09:08 GMT`) |
| `textforecast/tf-landoverview.json` | 200 | 153278 | `/textforecast/3.0/landoverview.json` | Land overview |
| `textforecast/tf-sea-en.json` | 200 | 114763 | `/textforecast/3.0/sea_en.json` | Sea forecast in English |
| `tidalwater/tw-available.json` | 200 | 8970 | `/tidalwater/1.1/available.json` | List of harbours |
| `tidalwater/tw-harbor-invalid.txt` | 400 | 402 | `/tidalwater/1.1/?harbor=narnia` | Invalid harbour, expect 400 with list |
| `tidalwater/tw-harbor-oslo.txt` | 200 | 57936 | `/tidalwater/1.1/?harbor=oslo` | Plain text table |
