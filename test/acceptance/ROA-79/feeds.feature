Feature: The alert trigger keys its state by feed URL

  # ROA-79. R-TR-02 to R-TR-05, R-CA-01, R-CA-03, R-CA-07, R-CA-09. See README.md in this directory.

  # Criterion 1
  Scenario: From the marine feed to every alert
    Given a MET Norway Weather Alert Trigger with Language "en", Geographic Domain "Marine" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:39Z was answered with test/fixtures/metalerts/ma-current-en-marine.json
    And its Geographic Domain was then changed to "Any", and its static data was kept
    And the clock reads 2026-12-03T21:50:44Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-en.json
    When n8n polls the trigger
    Then exactly one request is sent, to "https://api.met.no/weatherapi/metalerts/2.0/current.json" with the query lang=en
    And the request carries no If-Modified-Since header

  # Criterion 2
  Scenario Outline: The ids of another feed do not count
    Given a MET Norway Weather Alert Trigger with Language "en", Geographic Domain "Marine" and Include Alerts Active at Start <include>
    And its first poll at 2026-12-03T21:19:39Z was answered with test/fixtures/metalerts/ma-current-en-marine.json
    And its Geographic Domain was then changed to "Any", and its static data was kept
    And the clock reads 2026-12-03T21:50:44Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-en.json
    When n8n polls the trigger
    Then the trigger emits <count> items
    And their ids are <ids>

    Examples:
      | include | count | ids                                                           |
      | off     | 0     | none                                                          |
      | on      | 37    | exactly the ids of test/fixtures/metalerts/ma-current-en.json |

  # Criterion 3
  Scenario: Back to the marine feed
    Given a MET Norway Weather Alert Trigger with Language "en", Geographic Domain "Marine" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:39Z was answered with test/fixtures/metalerts/ma-current-en-marine.json
    And its Geographic Domain was then changed to "Any", its static data was kept, and its poll at 2026-12-03T21:50:44Z was answered with test/fixtures/metalerts/ma-current-en.json
    And its Geographic Domain was then changed back to "Marine", and its static data was kept
    And the clock reads 2026-12-03T22:01:00Z
    And MET answers with status 200, content type "application/json;charset=UTF-8", Last-Modified "Thu, 03 Dec 2026 22:01:00 GMT" and the body of test/fixtures/metalerts/ma-current-en-marine.json
    When n8n polls the trigger
    Then exactly one request is sent, with the query geographicDomain=marine and lang=en
    And the request carries If-Modified-Since "Thu, 03 Dec 2026 21:19:39 GMT"
    And the trigger emits nothing and raises nothing

  # Criterion 4
  Scenario: An answer that expires after 30 minutes
    Given a MET Norway Weather Alert Trigger with Language "en" and Geographic Domain "Marine"
    And the clock reads 2026-12-03T21:19:39Z
    And MET answers with status 200, content type "application/json;charset=UTF-8", Date "Thu, 03 Dec 2026 21:19:39 GMT", Expires "Thu, 03 Dec 2026 21:49:39 GMT", Last-Modified "Thu, 03 Dec 2026 21:19:39 GMT" and the body of test/fixtures/metalerts/ma-current-en-marine.json
    When n8n polls the trigger
    Then exactly one request is sent
    When the clock reads 2026-12-03T21:30:00Z
    And n8n polls the trigger
    Then no request is sent
    And the trigger emits nothing and raises nothing
    When the clock reads 2026-12-03T21:49:40Z
    And n8n polls the trigger
    Then exactly one request is sent, carrying If-Modified-Since "Thu, 03 Dec 2026 21:19:39 GMT"

  # Criterion 5
  Scenario: A deprecated or beta answer
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And the clock reads 2026-12-03T21:19:31Z
    And MET answers with status 203 and the body and the other headers of test/fixtures/metalerts/ma-current-nofilter.json and its .meta.json, with Last-Modified "Thu, 03 Dec 2026 21:18:33 GMT"
    When n8n polls the trigger
    Then exactly one request is sent
    When the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    And n8n polls the trigger
    Then the request carries no If-Modified-Since header
    And the trigger emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json
