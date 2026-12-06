Feature: Weather Alert Get Many handles MET's responses as the other resources do

  Every scenario uses Weather Alert Get Many with Language en, Geographic Domain marine, Output
  Simplified and a usable credential. A described response is made up by the test. A recorded
  one is served with the status and headers of its .meta.json. An API error and an input error
  are the two kinds that section 9 of the specification defines.

  Background:
    Given Weather Alert Get Many with Language "en", Geographic Domain "marine", Output Simplified and a usable credential

  # Criterion 1 (R-ER-01 to R-ER-07)
  # Described response: the status, Content-Type text/plain, and a body of two lines, the status
  # line and Request could not be served.
  Scenario Outline: A failing status gives the API error the other resources give
    Given MET answers with status <status> as described above
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is <cause>
    And the message is "<message>"

    Examples:
      | status | cause                   | message                                                   |
      | 400    | configuration-invalid   | MET Norway did not accept the request parameters          |
      | 403    | credential-invalid      | MET Norway refused the request                            |
      | 404    | none                    | MET Norway has no data for this request                   |
      | 422    | configuration-invalid   | The location is outside the area covered by Weather Alert |
      | 429    | rate-limited            | MET Norway is limiting requests from this n8n instance    |
      | 503    | temporarily-unavailable | MET Norway is temporarily unavailable                     |
      | 500    | none                    | MET Norway answered with status 500                       |

  # Criterion 2 (R-ER-11, R-ER-12)
  Scenario: A failing first item does not stop the second
    Given Continue On Fail on
    And two input items, the first with County "46" and the second with no County
    And MET answers the first request with status 503 as described in scenario 1
    And MET answers the second request with test/fixtures/metalerts/ma-current-en-marine.json
    When the node runs
    Then exactly two requests are sent
    And the first output item is exactly {"error": "MET Norway is temporarily unavailable"} and is paired with input item 0
    And the next 29 output items are the simplified alerts of ma-current-en-marine.json, each paired with input item 1

  # Criterion 2 (R-ER-11, R-ER-12)
  Scenario: After a 429 nothing more is sent
    Given Continue On Fail on
    And three input items, with County "46", "50" and "18"
    And MET answers the first request with status 429 as described in scenario 1
    When the node runs
    Then exactly one request is sent
    And each of the three output items is exactly {"error": "MET Norway is limiting requests from this n8n instance"}, paired with its own input item

  # Criterion 3 (R-ER-08)
  # Described response: status 200, Content-Type text/html, and an HTML page with the title MetAlerts.
  Scenario: An HTML page is not read as alerts
    Given MET answers with the HTML response described above
    When the node runs for one input item
    Then the item fails with an input error
    And the failure cause is configuration-invalid
    And the message is "MET Norway does not recognise the request path"

  # Criterion 4 (R-ER-09)
  # Described response: status 200, Content-Type application/json, and the first 4096 bytes of
  # test/fixtures/metalerts/ma-current-en-marine.json as body.
  Scenario: A cut-off body fails as unreadable
    Given MET answers with the cut-off response described above
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is temporarily-unavailable
    And the message is "MET Norway sent a response that could not be read"

  # Criterion 5 (R-ER-10)
  # Described response: status 203 with the body and the other headers of
  # test/fixtures/metalerts/ma-current-en-marine.json and its .meta.json.
  Scenario: A 203 gives its alerts with the warning
    Given MET answers with the 203 response described above
    When the node runs for one input item
    Then the node outputs 29 items and does not fail
    And the source.warning of every item is "MET Norway marks this product version as deprecated or in beta."

  # Criterion 6 (R-OUT-10)
  # Described response: status 200, Content-Type application/json, empty body.
  Scenario: An empty answer gives no items
    Given MET answers with the empty response described above
    When the node runs for one input item
    Then the node outputs no items
    And the item does not fail
