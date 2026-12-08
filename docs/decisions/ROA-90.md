# ROA-90: README passages on the terms, the Contact and the spacing of requests

The change is in `README.md` and `CHANGELOG.md` only. Its acceptance tests are in `test/acceptance/ROA-90/`.

## 1. The terms say they are read and accepted before use

The paragraph after the quotation now says that the user must read and accept the terms before using the node, as the terms themselves say. The phrase "accept them when you use it" is gone, since the quotation says the terms must be accepted before the service is used (R-DOC-02).

## 2. A request sent by other means is described, not forbidden

The sentence "Do not use the node to send requests to MET Norway by other means." is replaced by a statement of what holds: a request sent by other means, such as n8n's HTTP Request node, goes through none of the node's store, minimum intervals, pauses or spacing of requests, and MET's terms apply to it as well (R-DOC-02).

## 3. The logging is a fact, and the Contact is how MET reaches the operator

The sentence no longer gives the logging as the reason MET can reach the operator. It now reads "MET reaches you through the Contact." and, in a sentence of its own, that MET logs the IP address of the n8n server and the coordinates requested (R-DOC-01).

## 4. The 200 ms spacing is given per execution

The last item of the limits says that the requests of one execution are sent one at a time, at least 200 ms apart, and that executions running at the same time each keep their own spacing, so their requests are not spaced from each other (R-REQ-04, R-DOC-03). The statement about MET's 20 requests a second and shared packages stays.

## 5. No semicolons in the README

The five items of the refused-Contact list end with a full stop instead of a semicolon, as the rest of the node's public text does. The list still names every form the node refuses (R-DOC-01).
