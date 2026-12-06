Feature: A 304 or an empty body sent with gzip encoding does not stop the node

  An empty body has nothing to decode and is passed on as empty, whatever its content-encoding
  says. MET's real 304, which carries content-encoding gzip, then revalidates the stored body.
  R-REQ-02, R-CA-07 and R-CA-08.

  # Criterion 1
  Scenario: The recorded 304 for Land Overview
    Given a MET Norway Weather node with Resource "Text Forecast", Forecast Type "Land Overview" and Output "Raw"
    And the node ran at 2026-12-03T21:51:27Z with an empty store
    And MET answered that request with test/fixtures/textforecast/tf-landoverview.json
    And the clock reads 2026-12-03T22:40:58Z
    When the node runs again with the same parameters
    Then one request is sent, with the header If-Modified-Since "Thu, 03 Dec 2026 21:09:08 GMT"
    When MET answers with status 304, an empty body and the response headers of test/fixtures/textforecast/tf-landoverview-ims.meta.json, content-encoding "gzip" included
    Then the node outputs one item and does not fail
    And the item's data has the same content as tf-landoverview.json
    And the item's source.fromStore is true
    And the item's source.fetchedAt is "2026-12-03T21:51:27Z"
    And the item's source.revalidatedAt is "2026-12-03T22:40:58Z"
    And the item's source.lastModified is "2026-12-03T21:09:08Z"
    And the store entry for the URL holds the next allowed time 2026-12-03T22:46:42Z

  # Criterion 2
  Scenario Outline: An empty encoded body gives no items
    Given a MET Norway Weather node with Resource "Weather Alert", Operation "Get Many", Language "en", Geographic Domain "marine" and Output "Simplified"
    And MET answers with status 200, content-type "application/json", content-encoding "<encoding>" and an empty body
    When the node runs for one input item
    Then the node outputs no items
    And the item does not fail

    Examples:
      | encoding |
      | gzip     |
      | deflate  |
