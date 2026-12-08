Feature: Limit the store, keep timing without bodies and pause after refusals

  Every MET answer is status 200 with the body of lf-compact-bergen.json, a Date equal to the clock
  and an Expires one minute later, unless a step says otherwise. Every Forecast node uses Operation
  Get, Detail Compact, Longitude 5.3221, no Altitude and Raw output.

  # Criterion 1
  Scenario: Too large to keep
    Given a Forecast node with Latitude 60.01 and an empty store
    And the clock reads 2026-12-03T12:00:00Z
    When the node runs and MET answers with a body of 600000 bytes
    Then the item succeeds
    When the node runs again at 2026-12-03T12:10:00Z
    Then no request is sent
    And the item fails with an input error whose message is "MET Norway allows this request again at 2026-12-03T12:30:00Z"
    When the node runs again at 2026-12-03T12:30:01Z
    Then one request is sent

  # Criterion 2
  Scenario: Using a stored body protects it from removal
    Given a Forecast node with an empty store
    When it runs at 2026-12-03T12:00:00Z with Latitude 60.01
    And it runs at 2026-12-03T12:01:00Z with Latitude 60.02
    And it runs at 2026-12-03T12:02:00Z with 18 input items, Latitude 60.03 to 60.20 in steps of 0.01
    Then 20 requests have been sent and 20 bodies are stored
    When it runs at 2026-12-03T12:03:00Z with Latitude 60.01
    Then no request is sent and the item's source.fromStore is true
    When it runs at 2026-12-03T12:04:00Z with Latitude 60.21
    Then one request is sent
    When it runs at 2026-12-03T12:05:00Z with Latitude 60.02
    Then no request is sent
    And the item fails with an input error whose message is "MET Norway allows this request again at 2026-12-03T12:31:00Z"
    When it runs at 2026-12-03T12:05:10Z with Latitude 60.01
    Then no request is sent and the item's source.fromStore is true

  # Criterion 3
  Scenario: The total size limit removes the oldest body
    Given a Forecast node with an empty store
    When it runs at 2026-12-03T12:00:00Z with Latitude 60.01 and MET answers with a body of 300000 bytes
    And it runs at 2026-12-03T12:01:00Z with Latitude 60.02 and MET answers with a body of 300000 bytes
    And it runs at 2026-12-03T12:02:00Z with Latitude 60.03 and MET answers with a body of 300000 bytes
    And it runs at 2026-12-03T12:03:00Z with Latitude 60.04 and MET answers with a body of 300000 bytes
    And it runs at 2026-12-03T12:04:00Z with Latitude 60.01
    Then no request is sent for Latitude 60.01
    And the item fails with an input error whose message is "MET Norway allows this request again at 2026-12-03T12:30:00Z"
    When it runs at 2026-12-03T12:04:10Z with Latitude 60.02
    Then no request is sent and the item's source.fromStore is true

  # Criterion 4
  Scenario: A CAP file outlives older Forecast bodies
    Given a MET Norway Weather node with an empty store
    When it runs at 2026-12-03T12:00:00Z with Resource "Weather Alert", Operation "Get" and the id "2.49.0.1.578.0.261203220000.0847_1_0"
    And MET answers with the recorded response ma-cap-first-alert
    And it runs at 2026-12-03T12:01:00Z as a Forecast node with Latitude 60.01
    And it runs at 2026-12-03T12:01:30Z as a Forecast node with 18 input items, Latitude 60.02 to 60.19 in steps of 0.01
    Then 20 bodies are stored
    When it runs at 2026-12-03T12:02:00Z as a Forecast node with Latitude 60.20
    Then one request is sent
    When it runs at 2026-12-03T12:03:00Z with Resource "Weather Alert", Operation "Get" and the same id
    Then no request is sent and the item's source.fromStore is true
    When it runs at 2026-12-03T12:03:10Z as a Forecast node with Latitude 60.01
    Then no request is sent
    And the item fails with an input error whose message is "MET Norway allows this request again at 2026-12-03T12:31:00Z"

  # Criterion 5
  Scenario: The 201st URL pushes out the oldest timing
    Given a Forecast node with an empty store
    When it runs at 2026-12-03T12:00:00Z with Latitude 60.001
    And it runs at 2026-12-03T12:00:01Z with Latitude 60.002
    And it runs at 2026-12-03T12:00:02Z with 199 input items, Latitude 60.003 to 60.201 in steps of 0.001
    And it runs at 2026-12-03T12:10:00Z with Latitude 60.002
    Then no request is sent
    And the item fails with an input error whose message is "MET Norway allows this request again at 2026-12-03T12:30:01Z"
    When it runs at 2026-12-03T12:10:05Z with Latitude 60.001
    Then one request is sent

  # Criterion 6
  Scenario: Duplicate items share one request
    Given the clock reads 2026-12-03T12:00:00Z
    And a MET Norway Weather node with Resource "Forecast", Operation "Get", Detail "Complete", Raw output and an empty store
    When it runs once with these input items:
      | latitude | longitude | altitude |
      | 60.3913  | 5.3221    | 12       |
      | 35.6762  | 139.6503  |          |
      | 60.39134 | 5.32206   | 12       |
    And MET answers the Bergen request with the recorded response lf-complete-bergen and the Tokyo request with the recorded response lf-complete-tokyo
    Then exactly two requests are sent
    And the outputs for input items 1 and 3 both have data with the same content as test/fixtures/locationforecast/lf-complete-bergen.json
    And the output for input item 2 has data with the same content as test/fixtures/locationforecast/lf-complete-tokyo.json

  # Criterion 6
  Scenario: The rule holds when the body cannot be stored
    Given the clock reads 2026-12-03T12:00:00Z
    And a Forecast node with an empty store
    When it runs once with two input items, both with Latitude 60.01
    And MET answers with a body of 600000 bytes
    Then exactly one request is sent
    And the outputs for both input items have data with the content of that body

  # Criterion 7
  Scenario Outline: A server fault holds back the URL
    Given a Forecast node with Latitude 60.01
    And the node stored a body for that URL at 2026-12-03T11:00:00Z, with next allowed time 2026-12-03T11:30:00Z
    And the clock reads 2026-12-03T12:00:00Z
    When the node runs and MET answers status <status> with Content-Type "text/plain;charset=UTF-8" and body "<status>"
    Then the item fails with the message "MET Norway is temporarily unavailable"
    When the node runs again at 2026-12-03T12:00:30Z
    Then no request is sent
    And the node outputs the body stored at 11:00 with source.fromStore true

    Examples:
      | status |
      | 502    |
      | 503    |
      | 504    |

  # Criterion 7
  Scenario: A server fault with no stored body stops the repeat
    Given a Forecast node with Latitude 60.02 and an empty store
    And the clock reads 2026-12-03T12:00:00Z
    When the node runs and MET answers status 503 with Content-Type "text/plain;charset=UTF-8" and body "503"
    And the node runs again at 2026-12-03T12:00:30Z
    Then no request is sent
    And the item fails with an input error whose message is "MET Norway allows this request again at " followed by a time no earlier than 2026-12-03T12:01:00Z

  # Criterion 8
  Scenario: A quiet period covers every URL of the node
    Given a Forecast node with Latitude 60.01
    And the node stored a body for that URL at 2026-12-03T11:00:00Z, with next allowed time 2026-12-03T11:30:00Z
    And the clock reads 2026-12-03T12:00:00Z
    When the node runs and MET answers status 429 with Content-Type "text/plain;charset=UTF-8", body "429" and no Retry-After header
    Then the item fails with the message "MET Norway is limiting requests from this n8n instance"
    When the node runs at 2026-12-03T12:05:00Z with Latitude 60.01
    Then no request is sent
    And the node outputs the body stored at 11:00 with source.fromStore true
    When the node runs at 2026-12-03T12:05:10Z with Latitude 60.02, for which nothing is stored
    Then no request is sent
    And the item fails with an input error whose message is "Requests to MET Norway are paused until 2026-12-03T12:10:00Z"
    When the node runs at 2026-12-03T12:10:01Z with Latitude 60.02
    Then one request is sent

  # Criterion 9
  Scenario: The operator can try again at once
    Given a Forecast node with Latitude 60.01 and an empty store
    And the clock reads 2026-12-03T12:00:00Z
    When the node runs and MET answers status 403 with Content-Type "text/plain;charset=UTF-8" and body "403 Forbidden"
    Then the item fails with the message "MET Norway refused the request"
    When the node runs again at 2026-12-03T12:00:10Z
    Then one request is sent
    When the node runs at 2026-12-03T12:00:20Z with Latitude 60.02
    Then one request is sent
