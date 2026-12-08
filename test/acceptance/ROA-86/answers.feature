Feature: The alert trigger gives nothing for a 204 or an empty answer

  # ROA-86. R-ER-07, R-ER-08, R-OUT-10, R-CA-11, R-TR-06, R-TR-08. See README.md in this directory.

  # Criterion 1
  Scenario: A poll answered with a 204 keeps what it had stored
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:35:00Z
    And MET answers with a 204
    When n8n polls the trigger
    Then exactly one request is sent
    And the poll raises nothing
    And the trigger emits nothing
    When the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    And n8n polls the trigger
    Then the request carries If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And the trigger emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json

  # Criterion 1
  Scenario: A poll answered with an empty 200 keeps the ids it had stored
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:35:00Z
    And MET answers with an empty 200
    When n8n polls the trigger
    Then exactly one request is sent
    And the poll raises nothing
    And the trigger emits nothing
    When the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    And n8n polls the trigger
    Then the trigger emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json

  # Criterion 2
  Scenario: A poll answered with a 204 with an HTML type
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:35:00Z
    And MET answers with a 204 with an HTML type
    When n8n polls the trigger
    Then exactly one request is sent
    And the poll raises an input error with message "MET Norway does not recognise the request path" and failure cause configuration-invalid
    And the trigger emits nothing
    When the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    And n8n polls the trigger
    Then the request carries If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And the trigger emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json

  # Criterion 3
  Scenario: A manual run answered with a 204 returns no item
    Given a MET Norway Weather Alert Trigger with Language "en"
    And the clock reads 2026-12-03T21:49:53Z
    And MET answers with a 204
    When the trigger runs in manual mode
    Then exactly one request is sent
    And the run raises nothing
    And it returns no item

  # Criterion 3
  Scenario: A manual run answered with a 204 with an HTML type stores nothing
    Given a MET Norway Weather Alert Trigger with Language "en"
    And the clock reads 2026-12-03T21:49:53Z
    And MET answers with a 204 with an HTML type
    When the trigger runs in manual mode
    Then exactly one request is sent
    And the run raises an input error with message "MET Norway does not recognise the request path" and failure cause configuration-invalid
    When the clock reads 2026-12-03T21:50:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode again
    Then exactly one request is sent, with no If-Modified-Since header
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true
