Feature: The alert trigger keeps a pause and a hold after an answer it cannot decode

  The MET Norway Weather Alert Trigger records the quiet period of R-ER-13 and the next allowed time
  of R-ER-14 for a 429, 502, 503 or 504 whose body has a Content-Encoding the node does not decode,
  such as br, as for one whose body it can read.

  # Criterion 1
  Scenario Outline: A <status> in br to a manual run holds back the next manual run for 60 seconds
    Given a MET Norway Weather Alert Trigger with Language "en" and an empty store
    And the clock reads 2026-12-03T12:00:00Z
    And MET answers with a <status> in br
    When the trigger runs in manual mode
    Then exactly one request is sent, with no If-Modified-Since
    And the run fails with the message "The answer from MET Norway uses an unsupported Content-Encoding: br"
    When the clock reads 2026-12-03T12:00:30Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode
    Then no request is sent
    And the run raises an input error whose message is "MET Norway allows this request again at 2026-12-03T12:01:00Z"
    When the clock reads 2026-12-03T12:01:01Z
    And the trigger runs in manual mode
    Then exactly one request is sent, with no If-Modified-Since
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true

    Examples:
      | status |
      | 502    |
      | 503    |
      | 504    |

  # Criterion 2
  Scenario: A 502 in br to a manual run with a stored sample keeps the sample and holds back the next request
    Given a MET Norway Weather Alert Trigger with Language "en" and an empty store
    And the clock reads 2026-12-03T21:50:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    When the trigger runs in manual mode
    Then exactly one request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true
    When the clock reads 2026-12-03T22:05:00Z
    And MET answers with a 502 in br
    And the trigger runs in manual mode
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:50:52 GMT"
    And the run fails with the message "The answer from MET Norway uses an unsupported Content-Encoding: br"
    When the clock reads 2026-12-03T22:05:30Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode
    Then no request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true
    When the clock reads 2026-12-03T22:06:01Z
    And the trigger runs in manual mode
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:50:52 GMT"
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore false

  # Criterion 3
  Scenario: A 429 in br to a poll pauses a manual run that has no stored sample
    Given a MET Norway Weather Alert Trigger with Language "en" and an empty store
    And the clock reads 2026-12-03T12:00:00Z
    And MET answers with a 429 in br
    When n8n polls the trigger
    Then exactly one request is sent
    And the poll fails with the message "The answer from MET Norway uses an unsupported Content-Encoding: br"
    When the clock reads 2026-12-03T12:05:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode
    Then no request is sent
    And the run raises an input error whose message is "Requests to MET Norway are paused until 2026-12-03T12:10:00Z"
    When the clock reads 2026-12-03T12:10:01Z
    And the trigger runs in manual mode
    Then exactly one request is sent, with no If-Modified-Since
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true

  # Criterion 3
  Scenario: A 429 in br to a poll pauses a manual run that has a stored sample
    Given a MET Norway Weather Alert Trigger with Language "en" and an empty store
    And the clock reads 2026-12-03T21:50:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    When the trigger runs in manual mode
    Then exactly one request is sent
    When the clock reads 2026-12-03T22:05:00Z
    And MET answers with a 429 in br
    And n8n polls the trigger
    Then exactly one request is sent
    And the poll fails with the message "The answer from MET Norway uses an unsupported Content-Encoding: br"
    When the clock reads 2026-12-03T22:07:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode
    Then no request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true

  # Criterion 4
  Scenario: A 429 in br to a manual run holds back the next poll
    Given a MET Norway Weather Alert Trigger with Language "no"
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:35:00Z
    And MET answers with a 429 in br
    When the trigger runs in manual mode
    Then exactly one request is sent, for /metalerts/2.0/example.json?lang=no
    And the run fails with the message "The answer from MET Norway uses an unsupported Content-Encoding: br"
    When the clock reads 2026-12-03T21:40:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    And n8n polls the trigger
    Then no request is sent
    And the poll raises nothing
    And the trigger emits nothing
    When the clock reads 2026-12-03T21:45:01Z
    And n8n polls the trigger
    Then exactly one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And the trigger emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json
