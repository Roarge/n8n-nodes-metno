# ROA-67: Requests for several input items at least 200 ms apart

Date: 2026-12-05

## 1. One requester for the whole execution

Before this change the node made a new requester for each input item, so each item had its own queue and its own last start time. The second item's request could then start as soon as the first answer came in, with no gap of 200 ms (R-REQ-04). The node now creates one requester before its loop over the input items, so every request of one execution goes through the same queue and the same spacing, whichever item it belongs to.

## 2. The Contact is passed with each request

The Contact is still read and checked before every request (R-ID-07), so each item gets its own Contact value. For this reason the shared function takes the Contact on each call, `createSpacedRequest(send)` returning `(path, contact)`. `createMetRequester(send, contact)` keeps its earlier form and signature for the existing tests and the ROA-8 acceptance tests; it is now a thin wrapper around the shared function.

## 3. A single item is sent at once

The first request of an execution has no earlier start to wait for, so it is sent without any timer, as the acceptance tests require. Only the requests after it wait, for the rest of the 200 ms measured from the start of the previous one.

## 4. Requests of different executions are not spaced

Spacing is kept for the requests of one execution only, as the specification and the issue ask. Each node execution creates its own requester.
