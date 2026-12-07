Feature: Conditional polls, failed polls and samples of the weather alert trigger

  # ROA-34. R-TR-05, R-TR-06, R-TR-07, R-TR-08. See README.md in this directory.

  # Criterion 1
  Scenario: Conditional polls
    Given a MET Norway Weather Alert Trigger with Language "no" and empty static data
    And the clock reads 2026-12-03T21:19:31Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter.json and the headers of its .meta.json (Last-Modified "Thu, 03 Dec 2026 21:18:33 GMT")
    When n8n polls the trigger
    Then the request carries no If-Modified-Since header
    When the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json and the headers of its .meta.json (Last-Modified "Thu, 03 Dec 2026 21:51:27 GMT")
    And n8n polls the trigger
    Then the request carries If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    When the clock reads 2026-12-03T22:05:00Z
    And n8n polls the trigger
    Then the request carries If-Modified-Since "Thu, 03 Dec 2026 21:51:27 GMT"

  # Criterion 2
  Scenario: Feed not modified
    Given a MET Norway Weather Alert Trigger with Language "no" whose polls at 2026-12-03T21:19:31Z and 2026-12-03T21:51:53Z were answered as in scenario 1
    And the clock reads 2026-12-03T22:05:00Z
    And MET answers with status 304, an empty body, Date "Thu, 03 Dec 2026 22:05:00 GMT" and Expires "Thu, 03 Dec 2026 22:06:10 GMT"
    When n8n polls the trigger
    Then the trigger emits nothing and raises nothing
    When the clock reads 2026-12-03T22:20:00Z
    And MET answers with status 200, content type application/json, Last-Modified "Thu, 03 Dec 2026 21:51:27 GMT" and the body of test/fixtures/metalerts/ma-current-nofilter-ims.json
    And n8n polls the trigger
    Then the request carries If-Modified-Since "Thu, 03 Dec 2026 21:51:27 GMT"
    And the trigger emits nothing

  # Criterion 3
  Scenario Outline: Failed poll
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:35:00Z
    And MET answers with status <status> and an empty body
    When n8n polls the trigger
    Then the poll raises an API error with message "<message>" and failure cause <cause>
    And the trigger emits nothing
    When the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json (status 200)
    And n8n polls the trigger
    Then it emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json

    Examples:
      | status | message                                                 | cause                   |
      | 403    | MET Norway refused the request                          | credential-invalid      |
      | 429    | MET Norway is limiting requests from this n8n instance  | rate-limited            |
      | 503    | MET Norway is temporarily unavailable                   | temporarily-unavailable |
      | 500    | MET Norway answered with status 500                     | none                    |

  # Criterion 4
  Scenario: Testing the trigger in the editor
    Given a MET Norway Weather Alert Trigger with Language "en", Geographic Domain "marine" and County "46"
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json (status 200, 5 features)
    When the trigger runs in manual mode
    Then it sends one GET request to "https://api.met.no/weatherapi/metalerts/2.0/example.json"
    And the query holds exactly lang=en
    And it returns 1 item
    And the item holds:
      | field             | value                                                                                     |
      | id                | 2.49.0.1.578.0.20240319110603.082                                                         |
      | sample            | true                                                                                      |
      | status            | Test                                                                                      |
      | area              | Trøndelag                                                                                 |
      | awarenessColour   | yellow                                                                                    |
      | awarenessTypeName | forest-fire                                                                               |
      | lang              | en                                                                                        |
      | capUrl            | https://api.met.no/weatherapi/metalerts/2.0/example?cap=2.49.0.1.578.0.20240319110603.082 |
    And sample is the boolean true

  # Criterion 5
  Scenario: Manual run between two polls
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And at 2026-12-03T21:28:00Z it ran in manual mode and MET answered the example request with status 200 and the body of test/fixtures/metalerts/ma-example-en.json
    And the clock reads 2026-12-03T21:30:00Z
    And MET answers the feed request with status 200, content type application/json and the body of test/fixtures/metalerts/ma-example-en.json
    When n8n polls the trigger
    Then one request is sent
    And it emits 5 items
    When the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json (status 200)
    And n8n polls the trigger
    Then it emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json

  # Criterion 6
  Scenario: Four manual runs
    Given a MET Norway Weather Alert Trigger with Language "en"
    And the clock reads 2026-12-03T21:50:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json and the headers of its .meta.json (Expires "Thu, 03 Dec 2026 21:52:59 GMT", Date "Thu, 03 Dec 2026 21:50:52 GMT", Last-Modified "Thu, 03 Dec 2026 21:50:52 GMT")
    When the trigger runs in manual mode
    Then one request is sent
    When the clock reads 2026-12-03T21:52:00Z
    And the trigger runs in manual mode again
    Then no request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true
    When the clock reads 2026-12-03T21:58:00Z
    And the trigger runs in manual mode again
    Then no request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true
    When the clock reads 2026-12-03T22:01:00Z
    And the trigger runs in manual mode again
    Then one request is sent, carrying If-Modified-Since "Thu, 03 Dec 2026 21:50:52 GMT"
