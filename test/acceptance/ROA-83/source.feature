Feature: The alert trigger's items carry their source

  # ROA-83. R-OUT-04, R-OUT-05, R-ER-10. See README.md in this directory.

  # Criterion 1
  Scenario: The alerts in force at the first poll
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start on
    And the clock reads 2026-12-03T21:19:31Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter.json
    When n8n polls the trigger
    Then exactly one request is sent
    And the trigger emits exactly the 31 items whose ids are in test/fixtures/metalerts/ma-current-nofilter.json
    And each of them carries the source of the answer at 2026-12-03T21:19:31Z, with expires "2026-12-03T21:20:05Z" and lastModified "2026-12-03T21:18:33Z"

  # Criterion 2
  Scenario: New alerts at a later poll
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    When n8n polls the trigger
    Then exactly one request is sent
    And the trigger emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json
    And each of them carries the source of the answer at 2026-12-03T21:51:53Z, with expires "2026-12-03T21:53:01Z" and lastModified "2026-12-03T21:51:27Z"

  # Criterion 3
  Scenario: A poll answered with 203
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start on
    And the clock reads 2026-12-03T21:19:31Z
    And MET answers with status 203 and the body and the other headers of test/fixtures/metalerts/ma-current-nofilter.json and its .meta.json
    When n8n polls the trigger
    Then the trigger emits exactly the 31 items whose ids are in test/fixtures/metalerts/ma-current-nofilter.json
    And each of them carries the source of the answer at 2026-12-03T21:19:31Z, with expires "2026-12-03T21:20:05Z", lastModified "2026-12-03T21:18:33Z" and the warning

  # Criterion 3
  Scenario: A manual run answered with 203
    Given a MET Norway Weather Alert Trigger with Language "en"
    And the clock reads 2026-12-03T21:50:53Z
    And MET answers with status 203 and the body and the other headers of test/fixtures/metalerts/ma-example-en.json and its .meta.json
    When the trigger runs in manual mode
    Then exactly one request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true
    And the item carries the source of the answer at 2026-12-03T21:50:53Z, with expires "2026-12-03T21:52:59Z", lastModified "2026-12-03T21:50:52Z" and the warning
