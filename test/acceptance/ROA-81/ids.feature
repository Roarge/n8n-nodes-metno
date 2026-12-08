Feature: A 304 keeps ids that left the alert feed from being forgotten

  # ROA-81. R-TR-03, R-TR-05, R-CA-11. See README.md in this directory.

  # Criterion 1
  Scenario: An id that left the feed before a 304
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And its poll at 2026-12-03T21:51:53Z was answered with test/fixtures/metalerts/ma-current-nofilter-ims.json
    And the clock reads 2026-12-09T21:00:00Z
    And MET answers with status 304, an empty body, Date "Wed, 09 Dec 2026 21:00:00 GMT" and Expires "Wed, 09 Dec 2026 21:01:10 GMT"
    When n8n polls the trigger
    Then the request carries If-Modified-Since "Thu, 03 Dec 2026 21:51:27 GMT"
    And the trigger emits nothing and raises nothing
    When the clock reads 2026-12-11T12:00:00Z
    And MET answers with status 200, content type "application/json;charset=UTF-8", Last-Modified "Fri, 11 Dec 2026 11:59:00 GMT" and the body of test/fixtures/metalerts/ma-current-nofilter.json
    And n8n polls the trigger
    Then the trigger emits exactly the 18 items whose ids are in test/fixtures/metalerts/ma-current-nofilter.json and not in test/fixtures/metalerts/ma-current-nofilter-ims.json

  # Criterion 2
  Scenario Outline: A 304 after a stored answer that holds no list of alerts
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:35:00Z
    And MET answers with status 200, content type "application/json;charset=UTF-8", Last-Modified "Thu, 03 Dec 2026 21:34:00 GMT" and the body <body>
    When n8n polls the trigger
    Then exactly one request is sent
    When the clock reads 2026-12-03T21:46:00Z
    And MET answers with status 304, an empty body, Date "Thu, 03 Dec 2026 21:46:00 GMT" and Expires "Thu, 03 Dec 2026 21:47:10 GMT"
    And n8n polls the trigger
    Then exactly one request is sent, carrying If-Modified-Since "Thu, 03 Dec 2026 21:34:00 GMT"
    And the trigger emits nothing and raises nothing

    Examples:
      | body              |
      | {}                |
      | null              |
      | {"features":[{}]} |
