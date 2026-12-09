Feature: A 204 sets the next allowed time of its URL

  # ROA-89. R-CA-03, R-CA-04, R-CA-05, R-CA-06, R-CA-07, R-CA-11, R-CA-13, R-OUT-10, R-TR-02,
  # R-TR-04, R-TR-08. See README.md in this directory.

  # Criterion 1
  Scenario: A 204 holds back the next Forecast request for 30 minutes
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
    And it gives no items
    When the clock reads 2026-12-03T22:00:00Z
    And the node runs
    Then no request is sent
    And it gives 83 items, each with source.fromStore true and source.lastModified "2026-12-03T21:18:28Z"
    When the clock reads 2026-12-03T22:25:00Z
    And MET answers with a 304
    And the node runs
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:18:28 GMT"
    And it gives 83 items, each with source.fromStore true and source.lastModified "2026-12-03T21:18:28Z"

  # Criterion 2
  Scenario: A 204 with a later Expires holds back Weather Alert Get Many until then
    Given a Weather Alert node with an empty store
    And the clock reads 2026-12-03T21:19:31Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter.json
    When the node runs
    Then exactly one request is sent
    And it gives 31 items
    When the clock reads 2026-12-03T21:35:00Z
    And MET answers with a 204 that expires in 20 minutes
    And the node runs
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And it gives no items
    When the clock reads 2026-12-03T21:47:00Z
    And the node runs
    Then no request is sent
    And it gives 31 items, each with source.fromStore true
    When the clock reads 2026-12-03T21:56:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    And the node runs
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And it gives 37 items

  # Criterion 3
  Scenario: A first Forecast request answered with a 204 holds back the next one
    Given a Forecast node with an empty store
    And the clock reads 2026-12-03T12:00:00Z
    And MET answers with a 204 that expires in 1 minute
    When the node runs
    Then exactly one request is sent, with no If-Modified-Since
    And it gives no items
    When the clock reads 2026-12-03T12:10:00Z
    And the node runs
    Then no request is sent
    And the run raises an input error whose message is "MET Norway allows this request again at 2026-12-03T12:30:00Z"
    When the clock reads 2026-12-03T12:31:00Z
    And MET answers with a 204
    And the node runs
    Then exactly one request is sent, with no If-Modified-Since
    And it gives no items

  # Criterion 4
  Scenario: A 204 with a later Expires holds back the next poll until then
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:35:00Z
    And MET answers with a 204 that expires in 20 minutes
    When n8n polls the trigger
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And the poll raises nothing
    And the trigger emits nothing
    When the clock reads 2026-12-03T21:47:00Z
    And n8n polls the trigger
    Then no request is sent
    And the poll raises nothing
    And the trigger emits nothing
    When the clock reads 2026-12-03T21:56:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    And n8n polls the trigger
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And the trigger emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json

  # Criterion 4
  Scenario: A first poll answered with a 204 holds back the next poll
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And the clock reads 2026-12-03T12:00:00Z
    And MET answers with a 204 that expires in 20 minutes
    When n8n polls the trigger
    Then exactly one request is sent, with no If-Modified-Since
    And the poll raises nothing
    And the trigger emits nothing
    When the clock reads 2026-12-03T12:12:00Z
    And n8n polls the trigger
    Then no request is sent
    And the poll raises nothing
    And the trigger emits nothing
    When the clock reads 2026-12-03T12:21:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter.json
    And n8n polls the trigger
    Then exactly one request is sent, with no If-Modified-Since
    And the poll raises nothing
    And the trigger emits nothing

  # Criterion 5
  Scenario: After a 204 a manual run returns the stored sample until its next allowed time
    Given a MET Norway Weather Alert Trigger with Language "en"
    And the clock reads 2026-12-03T21:50:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    When the trigger runs in manual mode
    Then exactly one request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true
    When the clock reads 2026-12-03T22:05:00Z
    And MET answers with a 204
    And the trigger runs in manual mode
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:50:52 GMT"
    And the run raises nothing
    And it returns no item
    When the clock reads 2026-12-03T22:10:00Z
    And the trigger runs in manual mode
    Then no request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true

  # Criterion 5
  Scenario: After a 204 with no stored sample a manual run is refused until its next allowed time
    Given a MET Norway Weather Alert Trigger with Language "en"
    And the clock reads 2026-12-03T12:00:00Z
    And MET answers with a 204
    When the trigger runs in manual mode
    Then exactly one request is sent, with no If-Modified-Since
    And the run raises nothing
    And it returns no item
    When the clock reads 2026-12-03T12:05:00Z
    And the trigger runs in manual mode
    Then no request is sent
    And the run raises an input error whose message is "MET Norway allows this request again at 2026-12-03T12:10:00Z"
    When the clock reads 2026-12-03T12:11:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode
    Then exactly one request is sent, with no If-Modified-Since
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true
