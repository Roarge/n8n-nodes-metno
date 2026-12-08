Feature: The alert trigger refuses an HTML page, a redirect and a body that is not JSON

  # ROA-80. R-ER-08, R-ER-09, R-TR-06, R-TR-08, R-CA-11. See README.md in this directory.

  # Criterion 1
  Scenario Outline: A poll answered with something that is not the feed
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:35:00Z
    And MET answers with <answer>
    When n8n polls the trigger
    Then exactly one request is sent
    And the poll raises <error> with message "<message>" and failure cause <cause>
    And the trigger emits nothing
    When the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    And n8n polls the trigger
    Then the request carries If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And the trigger emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json

    Examples:
      | answer                          | error          | message                                           | cause                   |
      | an HTML page                    | an input error | MET Norway does not recognise the request path    | configuration-invalid   |
      | a redirect to the documentation | an input error | MET Norway does not recognise the request path    | configuration-invalid   |
      | a body that is not JSON         | an API error   | MET Norway sent a response that could not be read | temporarily-unavailable |

  # Criterion 2
  Scenario Outline: A manual run answered with something that is not the examples
    Given a MET Norway Weather Alert Trigger with Language "en"
    And the clock reads 2026-12-03T21:49:53Z
    And MET answers with <answer>
    When the trigger runs in manual mode
    Then exactly one request is sent
    And the run raises <error> with message "<message>" and failure cause <cause>
    When the clock reads 2026-12-03T21:50:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode again
    Then exactly one request is sent, with no If-Modified-Since header
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore false

    Examples:
      | answer                          | error          | message                                           | cause                   |
      | an HTML page                    | an input error | MET Norway does not recognise the request path    | configuration-invalid   |
      | a redirect to the documentation | an input error | MET Norway does not recognise the request path    | configuration-invalid   |
      | a body that is not JSON         | an API error   | MET Norway sent a response that could not be read | temporarily-unavailable |
