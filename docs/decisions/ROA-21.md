# ROA-21: Clear errors for failing statuses, and no request after 403 or 429

Date: 2026-12-05

The mapping of a failing status is in `nodes/MetNorwayWeather/errors.ts`. The node calls it in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts` for every status that is not 200 or 203. The issue asks for this record in `docs/decisions.md`; AGENTS.md asks for a file per issue, so the choices are here and `docs/decisions.md` is not changed.

## 1. Every failing status is an API error, a NodeApiError

A response from MET is an API error (section 9). The class is `NodeApiError` from `n8n-workflow` 3.4.1, the installed version. The error is thrown as before, so a run without Continue On Fail still fails with it.

## 2. Failure causes come from section 9, declared with the `failure` option

The installed `n8n-workflow` has a `Failure` type, with the causes `rate-limited`, `quota-exhausted` and `temporarily-unavailable` as timed causes, and `credential-invalid`, `configuration-invalid` and `node-defect` as actionable causes. The node declares them through the `failure` option of `NodeApiError`.

- 400, 422: `configuration-invalid`
- 403: `credential-invalid`
- 429: `rate-limited`, with no `retryAfterMs` or `resetsAtEpochMs`, because MET sends no rate-limit header (section 9)
- 502, 503, 504: `temporarily-unavailable`
- 404 and other statuses: no cause, so no `failure` is set

## 3. The description keeps MET's words

MET's explanation is the second non-empty line of its text body, trimmed, which is what R-ER-01 asks for. A 404 uses the same line. The 400 and 404 descriptions are that line. For any other status, which has no fixed line of its own, the description is MET's explanation, the lines after the first, joined with spaces, followed by `X-ErrorClass` when MET sends it.

## 4. The 403, 429 and 5xx descriptions are written here

Section 9 fixes the messages but not the descriptions of 403, 429 and 502 to 504. The 403 description names the Contact field and the MET Norway Weather API credential, and advises against trying again soon. The 429 description asks the user to slow down and not to repeat the request at once. The 5xx description says the service is down or overloaded and asks for a later try. The wording is ours and is checked by review.

## 5. A 422 names the resource, and a coverage only when one is given

The 422 message is `The location is outside the area covered by <resource>`, with the resource's display name: `Forecast` for Forecast Get, `Sun and Moon` for the sun and moon operations. A coverage can be passed to `statusError`, and then the description adds it after MET's line. Forecast gives none, so its description is MET's line alone and names no area. Nowcast, Subseasonal Forecast, Ocean Forecast and Air Quality are to pass their coverage when their issues add them.

## 6. A 403 or 429 stops the execution, and an error item follows

After a 403 or 429 the node keeps the error and sends no further request in the execution. With Continue On Fail, each remaining input item gets the same error as an output item, without a request, and the check comes before the Contact is read. Without Continue On Fail the error is thrown, which ends the run as it does for any error.

Other failing statuses (400, 404, 422, 5xx and the others) do not stop the run. With Continue On Fail they give an error item and the next item goes on. This is the item shape `{ "error": <message> }` with `pairedItem` set to the input item. The general behaviour of Continue On Fail, and the item index passed to n8n, belong to ROA-32 and ROA-35.

## 7. The item index stays on the error

The error for a failing status is given the item index, as the earlier status error was, so the change does not remove information. The wider passing of the item index is ROA-35.

## 8. No quiet period is recorded here

R-ER-13, R-ER-14 and R-ER-15 (quiet periods after 429, 5xx and 403) are ROA-28. This change sends no request after a 403 or 429 only within the execution.
