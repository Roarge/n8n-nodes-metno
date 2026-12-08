Feature: The alert trigger asks for the example in full once its stored body has been removed

  A manual run of the MET Norway Weather Alert Trigger sends If-Modified-Since only for an example
  URL whose body is still stored (R-TR-07, R-TR-08, R-CA-07, R-CA-08, R-CA-12, R-CA-14).

  # Criterion 1
  Scenario: A manual run asks for the example in full once its body has been removed
    Given a MET Norway Weather Alert Trigger with Language "en" and an empty store
    And the clock reads 2026-12-03T12:00:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    When the trigger runs in manual mode
    Then exactly one request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true
    When n8n polls the trigger with County 01 to 20, every 10 minutes from 2026-12-03T12:10:00Z, and MET answers each with the recorded response test/fixtures/metalerts/ma-current-county99.json
    Then 20 bodies are stored
    And the store does not keep the body of /metalerts/2.0/example.json?lang=en
    And the store keeps the body of /metalerts/2.0/current.json?county=01&lang=en
    When the clock reads 2026-12-03T15:40:00Z
    And MET answers a request with If-Modified-Since with a 304, and any other request with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode
    Then exactly one request is sent
    And the request carries no If-Modified-Since
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore false
    And the store keeps the body of /metalerts/2.0/example.json?lang=en
    When the clock reads 2026-12-03T15:45:00Z
    And the trigger runs in manual mode
    Then no request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true
    When the clock reads 2026-12-03T15:51:00Z
    And the trigger runs in manual mode
    Then exactly one request is sent
    And the request carries If-Modified-Since "Thu, 03 Dec 2026 21:50:52 GMT"
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true
