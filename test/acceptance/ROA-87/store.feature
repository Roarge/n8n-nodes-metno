Feature: A 204 replaces the stored answer of the MET Norway Weather node
  A 204 gives no items and leaves the stored entry of its URL as it was, with its body, status and
  Last-Modified, so the next request carries If-Modified-Since and a 304 returns the stored body.

  # ROA-87. R-CA-11, R-CA-07, R-CA-08, R-OUT-10. See README.md in this directory.

  # Criterion 1
  Scenario: A 204 leaves the stored Forecast as it was
    Given a Forecast node with an empty store
    And the clock reads 2026-12-03T21:18:29Z
    And MET answers with the recorded response test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs
    Then exactly one request is sent
    And it gives 83 items
    When the clock reads 2026-12-03T21:50:00Z
    And MET answers with a 204
    And the node runs
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:18:28 GMT"
    And the run raises nothing
    And it gives no items
    When the clock reads 2026-12-03T22:25:00Z
    And MET answers with a 304
    And the node runs
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:18:28 GMT"
    And the run raises nothing
    And it gives 83 items, each with source.fromStore true and source.lastModified "2026-12-03T21:18:28Z"

  # Criterion 2
  Scenario: A 204 leaves the stored alerts as they were
    Given a Weather Alert node with an empty store
    And the clock reads 2026-12-03T21:19:31Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter.json
    When the node runs
    Then exactly one request is sent
    And it gives 31 items
    When the clock reads 2026-12-03T21:35:00Z
    And MET answers with a 204
    And the node runs
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And the run raises nothing
    And it gives no items
    When the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    And the node runs
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And it gives 37 items
