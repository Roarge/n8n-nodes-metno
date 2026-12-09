Feature: The alert trigger's sample from the store counts as use

  # Criterion 1
  Scenario: A sample served during a quiet period outlives the bodies used before it
    Given a MET Norway Weather Alert Trigger with Language "en" and an empty store
    And the clock reads 2026-12-03T12:00:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    When the trigger runs in manual mode
    Then exactly one request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true
    When n8n polls the trigger with County 01 to 19, every 10 minutes from 2026-12-03T12:01:00Z, and MET answers each with the recorded response test/fixtures/metalerts/ma-current-county99.json
    Then 20 bodies are stored
    When the clock reads 2026-12-03T15:11:00Z
    And County is "20"
    And MET answers with a 429
    And n8n polls the trigger
    Then exactly one request is sent
    And the poll raises the API error "MET Norway is limiting requests from this n8n instance" with failure cause rate-limited
    When the clock reads 2026-12-03T15:12:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode
    Then no request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true
    When the clock reads 2026-12-03T15:22:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-county99.json
    And n8n polls the trigger
    Then exactly one request is sent
    And the trigger emits nothing
    And 20 bodies are stored
    And the store keeps the body of /metalerts/2.0/example.json?lang=en
    And the store does not keep the body of /metalerts/2.0/current.json?county=01&lang=en
    When the clock reads 2026-12-03T15:32:00Z
    And County is "21"
    And MET answers with a 429
    And n8n polls the trigger
    Then exactly one request is sent
    And the poll raises the API error "MET Norway is limiting requests from this n8n instance" with failure cause rate-limited
    When the clock reads 2026-12-03T15:33:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode
    Then no request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true

  # Criterion 2
  Scenario: A sample served before its next allowed time outlives the bodies used before it
    Given a MET Norway Weather Alert Trigger with Language "en" and an empty store
    And the clock reads 2026-12-03T12:00:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    When the trigger runs in manual mode
    Then exactly one request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true
    When the clock reads 2026-12-03T12:01:00Z
    And County is "01"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-county99.json
    And n8n polls the trigger
    Then exactly one request is sent
    And the trigger emits nothing
    When the clock reads 2026-12-03T12:05:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode
    Then no request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true
    When n8n polls the trigger with County 02 to 19, every 10 minutes from 2026-12-03T12:11:00Z, and MET answers each with the recorded response test/fixtures/metalerts/ma-current-county99.json
    Then 20 bodies are stored
    When the clock reads 2026-12-03T15:11:00Z
    And County is "20"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-county99.json
    And n8n polls the trigger
    Then exactly one request is sent
    And the trigger emits nothing
    And 20 bodies are stored
    And the store keeps the body of /metalerts/2.0/example.json?lang=en
    And the store does not keep the body of /metalerts/2.0/current.json?county=01&lang=en
    When the clock reads 2026-12-03T15:21:00Z
    And County is "21"
    And MET answers with a 429
    And n8n polls the trigger
    Then exactly one request is sent
    And the poll raises the API error "MET Norway is limiting requests from this n8n instance" with failure cause rate-limited
    When the clock reads 2026-12-03T15:22:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode
    Then no request is sent
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082", sample true and source.fromStore true
