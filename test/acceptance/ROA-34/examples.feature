Feature: Weather Alert Get Examples

  # ROA-34. R-AL-10. See README.md in this directory.

  # Criterion 7
  Scenario: Example alerts in English
    Given the Weather Alert resource with operation Get Examples and Output Simplified
    And Language "en"
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json (status 200)
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/metalerts/2.0/example.json"
    And the query holds exactly lang=en
    And it outputs 5 items, one per feature, in MET's order
    And the third item holds:
      | field              | value                                                                                     |
      | id                 | 2.49.0.1.578.0.20240313092545.058                                                         |
      | status             | Test                                                                                      |
      | event              | rainFlood                                                                                 |
      | area               | Vestland                                                                                  |
      | lang               | en                                                                                        |
      | intervalStart      | 2024-03-13T13:15:00+00:00                                                                 |
      | intervalEnd        | 2034-03-13T15:15:00+00:00                                                                 |
      | capUrl             | https://api.met.no/weatherapi/metalerts/2.0/example?cap=2.49.0.1.578.0.20240313092545.058 |
      | awareness_type     | 13; rain-flood                                                                            |
      | awarenessLevel     | 2                                                                                         |
      | awarenessColour    | yellow                                                                                    |
      | awarenessTypeId    | 13                                                                                        |
      | awarenessTypeName  | rain-flood                                                                                |
    And the third item holds county ["46"]
    And no item has a field named resources, geometry, altitude_above_sea_level or ceiling_above_sea_level

  # Criterion 8
  Scenario: Example alerts in Norwegian
    Given the Weather Alert resource with operation Get Examples
    And Language "no"
    And MET answers with status 200, content type application/json and the body {"features":[],"lang":"no","lastChange":"2026-12-03T21:50:52+00:00","type":"FeatureCollection"}
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/metalerts/2.0/example.json"
    And the query holds exactly lang=no
