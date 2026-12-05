Feature: Requests for several input items at least 200 ms apart

  The requests of one execution go out one at a time, with at least 200 ms between the start of
  one and the start of the next, whichever input item each belongs to. A single item is sent
  without any wait. The scenarios run on a clock the test controls, starting at 0 ms.

  Background:
    Given a MET Norway Weather API credential whose Contact is usable

  # Criterion 1
  Scenario: Two input items and a quick first answer
    Given the MET Norway Weather node with Resource "Forecast" and Operation "Get"
    And Detail set to Complete and Output set to Raw
    And two input items, the first with Latitude 60.3913, Longitude 5.3221 and Altitude 12, the second with Latitude 35.6762 and Longitude 139.6503
    And MET answers the first request with test/fixtures/locationforecast/lf-complete-bergen.json 0 ms after it starts
    And MET answers the second request with test/fixtures/locationforecast/lf-complete-tokyo.json 0 ms after it starts
    When the node runs
    Then exactly two requests are sent
    And the first request starts at 0 ms
    And the second request starts no earlier than 200 ms after the first started
    And the node outputs exactly two items, in input order
    And the data of the first item deep-equals the parsed JSON of lf-complete-bergen.json
    And the data of the second item deep-equals the parsed JSON of lf-complete-tokyo.json

  # Criterion 2
  Scenario: A slow first answer holds the second request back
    Given the MET Norway Weather node with Resource "Forecast" and Operation "Get"
    And Detail set to Complete and Output set to Raw
    And two input items, the first with Latitude 60.3913, Longitude 5.3221 and Altitude 12, the second with Latitude 35.6762 and Longitude 139.6503
    And MET answers the first request with test/fixtures/locationforecast/lf-complete-bergen.json 700 ms after it starts
    And MET answers the second request with test/fixtures/locationforecast/lf-complete-tokyo.json 0 ms after it starts
    When the node runs
    Then exactly two requests are sent
    And the second request starts no earlier than 700 ms
    And at no moment are two requests waiting for an answer

  # Criterion 3
  Scenario: A single item is not held back
    Given the MET Norway Weather node with Resource "Forecast" and Operation "Get"
    And Detail left at its default and Output set to Raw
    And one input item with Latitude 60.3913, Longitude 5.3221 and Altitude 12
    And MET answers with test/fixtures/locationforecast/lf-compact-bergen.json 0 ms after the request starts
    When the node runs
    Then exactly one request is sent
    And it starts at 0 ms
    And the node outputs exactly one item, whose data deep-equals the parsed JSON of lf-compact-bergen.json
