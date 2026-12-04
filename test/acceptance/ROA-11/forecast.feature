Feature: MET Norway Weather node with Forecast Get and raw output

  The node sends one Locationforecast request per input item and, with Output set to Raw,
  gives MET's answer unchanged in data, together with source.

  Background:
    Given a MET Norway Weather API credential whose Contact is usable

  # Criterion 1
  Scenario: Compact is requested by default
    Given the MET Norway Weather node with Resource "Forecast" and Operation "Get"
    And Detail left at its default
    And Latitude 60.3913, Longitude 5.3221 and Altitude 12
    And Output set to Raw
    When the node runs for one input item
    Then exactly one request is sent
    And it is a GET to https://api.met.no/weatherapi/locationforecast/2.0/compact
    And its query parameters are exactly lat=60.3913, lon=5.3221 and altitude=12, in any order

  # Criterion 2
  Scenario: Complete is requested when chosen
    Given the MET Norway Weather node with Resource "Forecast" and Operation "Get"
    And Detail set to Complete
    And Latitude 60.3913, Longitude 5.3221 and Altitude 12
    And Output set to Raw
    When the node runs for one input item
    Then exactly one request is sent
    And it is a GET to https://api.met.no/weatherapi/locationforecast/2.0/complete
    And its query parameters are exactly lat=60.3913, lon=5.3221 and altitude=12, in any order

  # Criterion 3
  Scenario: No altitude parameter when Altitude is empty
    Given the MET Norway Weather node with Resource "Forecast" and Operation "Get"
    And Detail set to Complete
    And Latitude 35.6762, Longitude 139.6503 and Altitude left empty
    And Output set to Raw
    When the node runs for one input item
    Then exactly one request is sent
    And it is a GET to https://api.met.no/weatherapi/locationforecast/2.0/complete
    And its query parameters are exactly lat=35.6762 and lon=139.6503, in any order
    And no altitude parameter is sent, not even an empty one

  # Criterion 4
  Scenario: Raw output gives the body from MET unchanged
    Given Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221, Altitude 12 and Output Raw
    And MET answers with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs for one input item
    Then the node outputs exactly one item
    And the item has exactly two top-level fields, data and source
    And data deep-equals the parsed JSON of lf-compact-bergen.json
    And data.properties.timeseries holds 83 time steps, the first with time "2026-12-03T21:00:00Z"
    And source is an object

  # Criterion 5
  Scenario: Raw output gives one item per request
    Given Forecast Get with Detail Complete and Output Raw
    And two input items, the first with Latitude 60.3913, Longitude 5.3221 and Altitude 12, the second with Latitude 35.6762 and Longitude 139.6503
    And MET answers the first request with test/fixtures/locationforecast/lf-complete-bergen.json
    And MET answers the second request with test/fixtures/locationforecast/lf-complete-tokyo.json
    When the node runs
    Then exactly two requests are sent
    And the node outputs exactly two items, in input order
    And the data of the first item deep-equals the parsed JSON of lf-complete-bergen.json, with 84 time steps
    And the data of the second item deep-equals the parsed JSON of lf-complete-tokyo.json, with 90 time steps

  # Criterion 6
  Scenario: Resource and Operation follow the standard n8n settings
    Given the description of the MET Norway Weather node
    When its parameters are read
    Then it has a parameter with display name "Resource", name "resource" and noDataExpression true
    And that parameter offers the option "Forecast" with value "forecast"
    And it has a parameter with display name "Operation", name "operation" and noDataExpression true, shown when Resource is "forecast"
    And that parameter offers the option "Get" with value "get" and action "Get a forecast for a location"
