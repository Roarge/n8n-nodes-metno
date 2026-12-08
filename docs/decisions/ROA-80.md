# ROA-80: the alert trigger refuses no HTML page, redirect or non-JSON body

The trigger is `nodes/MetNorwayWeatherAlertTrigger/MetNorwayWeatherAlertTrigger.node.ts`. Its acceptance tests are in `test/acceptance/ROA-80/`.

## 1. The trigger checks the answer as the Forecast node does

A poll (`poll`) and a manual run (`manualSample`) refuse an answer before anything is stored. A redirect the transport does not follow (`redirectRefused`) and an HTML page given with status 200 or 203 raise the input error "MET Norway does not recognise the request path" with failure cause `configuration-invalid` (R-ER-08). The check runs before the status check, so a refused redirect with status 302 is reported as that input error, not as a status error. A failing status with an HTML body is still reported by its status, as the issue and section 9 say.

## 2. A body that is not JSON is unreadable whatever its content type

The trigger requests its feed with `expectJson` set (the fourth argument of the spaced request). The transport then reads the body as JSON whatever its Content-Type, and flags a body that does not parse as unreadable (ROA-78). The trigger raises the API error "MET Norway sent a response that could not be read" with failure cause `temporarily-unavailable` (R-ER-09).

Side effect: a failing status whose body is valid JSON sent as `text/plain` now has its body parsed, so the description of its status error no longer uses the text lines. The status, message and cause are unchanged.

## 3. Nothing is stored for a refused answer

Both checks run before `storeResponse` and before the ids of the feed are updated, so a refused answer leaves the stored entry, its Last-Modified and the seen ids as they were (R-TR-06, R-CA-11). A poll still sets `lastRequestAt` before the request, so the 10 minutes of R-TR-02 start as for any failed request.
