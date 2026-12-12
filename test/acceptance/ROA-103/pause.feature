Feature: After a 429 the later items get the stored body or the pause message

  All scenarios use a usable credential, Output Simplified and one node whose static data is kept
  from one run to the next. Continue On Fail is on unless a scenario says otherwise. A Forecast
  node uses Resource Forecast, Operation Get and Detail Compact. A 429 is status 429 with
  Content-Type text/plain;charset=UTF-8, no Retry-After and the body 429. A 429 in br has
  Content-Encoding br as well, and a body the node does not decode.

  # Criterion 1 (R-ER-13, R-CA-06, R-ER-11, R-CA-14)
  # The answer of 21:18:29 may be asked for again from 21:48:53, so at 22:00:00 the Bergen item
  # would send a request if no 429 had come before it. Input item 3 has the URL of input item 0.
  Scenario: The items after a 429 are handled as during the quiet period
    Given a Forecast node with an empty store
    And the clock reads 2026-12-03T21:18:29Z
    And MET answers with the recorded response test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs for one input item with Latitude 60.3913, Longitude 5.3221 and Altitude 12
    Then exactly one request is sent
    And the node outputs 83 items
    When the clock reads 2026-12-03T22:00:00Z
    And MET answers with a 429
    And the node runs for four input items, in this order:
      | Latitude | Longitude | Altitude |
      | 59.9139  | 10.7522   |          |
      | 60.3913  | 5.3221    | 12       |
      | 63.4305  | 10.3951   |          |
      | 59.9139  | 10.7522   |          |
    Then exactly one request is sent, for input item 0
    And the node outputs 86 items
    And the first output item is exactly {"error": "MET Norway is limiting requests from this n8n instance"}, paired with input item 0
    And the next 83 output items are the simplified items of lf-compact-bergen.json, each with source.fromStore true and paired with input item 1
    And the next output item is exactly {"error": "Requests to MET Norway are paused until 2026-12-03T22:10:00Z"}, paired with input item 2
    And the last output item is exactly {"error": "Requests to MET Norway are paused until 2026-12-03T22:10:00Z"}, paired with input item 3

  # Criterion 2 (R-ER-13, R-ER-11)
  Scenario Outline: The items after a 429 fail with the pause message
    Given a MET Norway Weather node with Resource "<resource>" and Operation "<operation>" and an empty store
    And the clock reads 2026-12-03T12:00:00Z
    And three input items, with <inputs>
    And MET answers the first request with a 429
    When the node runs
    Then exactly one request is sent
    And the first output item is exactly {"error": "MET Norway is limiting requests from this n8n instance"}, paired with input item 0
    And the second output item is exactly {"error": "Requests to MET Norway are paused until 2026-12-03T12:10:00Z"}, paired with input item 1
    And the third output item is exactly {"error": "Requests to MET Norway are paused until 2026-12-03T12:10:00Z"}, paired with input item 2

    Examples:
      | resource      | operation | inputs                                                                                                                                   |
      | Forecast      | Get       | Detail "Compact" and Latitude 60.3913 Longitude 5.3221, then Latitude 59.9139 Longitude 10.7522, then Latitude 63.4305 Longitude 10.3951 |
      | Weather Alert | Get Many  | Language "en" and County "46", then "50", then "18"                                                                                      |

  # Criterion 3 (R-ER-13, R-ER-11)
  Scenario: The item after a 429 in br fails with the pause message
    Given a Forecast node with an empty store
    And the clock reads 2026-12-03T12:00:00Z
    And two input items, the first with Latitude 59.9139 and Longitude 10.7522 and the second with Latitude 60.3913 and Longitude 5.3221
    And MET answers the first request with a 429 in br
    When the node runs
    Then exactly one request is sent
    And the first output item is exactly {"error": "The answer from MET Norway uses an unsupported Content-Encoding: br"}, paired with input item 0
    And the second output item is exactly {"error": "Requests to MET Norway are paused until 2026-12-03T12:10:00Z"}, paired with input item 1

  # Criterion 4 (R-ER-05, R-ER-12)
  Scenario: The 429 stops the node as before
    Given Continue On Fail off
    And the node, the clock and the three input items of the Forecast row of scenario 2
    And MET answers the first request with a 429
    When the node runs
    Then exactly one request is sent
    And the node stops with the API error "MET Norway is limiting requests from this n8n instance"
