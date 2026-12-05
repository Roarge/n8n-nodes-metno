# ROA-22 decisions

Issue: documentation redirects, HTML answers, unreadable bodies and 203 (R-REQ-06, R-ER-08, R-ER-09, R-ER-10).

1. **Which statuses are redirects.** 301, 302, 303, 307 and 308, when the response has a `Location` header. Any other 3xx, or a redirect status without `Location`, is not a redirect and goes to the status mapping of R-ER-07.

2. **What a followable Location is.** After resolving the `Location` against the URL of the request, the address must use `https:`, have the host `api.met.no` with no port and no credentials, have a path under `/weatherapi/`, and not end in `/documentation` (ignoring trailing slashes). Anything else is refused. This follows R-REQ-06 literally, so `http:` and `docs.api.met.no` are refused.

3. **Redirect limit.** At most three redirects are followed for one request. The fourth redirect response is refused whatever its target, so at most four requests go out for one request.

4. **Every followed request goes through the spacing.** Each request sent, including a followed redirect, waits its turn and starts at least 200 ms after the previous one (R-REQ-04). A followed request is a GET with the same headers as the first.

5. **Refused redirect.** It fails as an input error (`NodeOperationError`), cause `configuration-invalid`, message "MET Norway does not recognise the request path" and a description advising an update of the package. It is the same error as an HTML answer (R-ER-08).

6. **HTML answers.** A response with status 200, 203 or 204 whose `Content-Type` media type is `text/html` or `application/xhtml+xml` is refused with the same R-ER-08 error. Status 204 is included because R-ER-08 names it. The HTML rule does not apply to a failing status, which goes to the status mapping.

7. **Unreadable bodies.** A non-empty body with a `application/json` content type that does not parse is unreadable. For status 200 or 203 it fails as an API error with cause `temporarily-unavailable` and message "MET Norway sent a response that could not be read" (R-ER-09). For other statuses the status mapping applies as before. An empty body is not unreadable (it is ROA-32's to decide), so it is passed on as an empty string.

8. **203 warning.** A 203 item's `source` holds `warning` with "MET Norway marks this product version as deprecated or in beta.", on Raw output and on every simplified item. A 200 item's `source` holds no `warning` key.
