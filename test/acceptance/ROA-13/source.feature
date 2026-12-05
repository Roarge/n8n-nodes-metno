Feature: The source block with times and attribution on every item

  Every item Forecast Get outputs carries source: when the data was received, when MET says it
  expires and was last modified, whether it came from the node's own store, which MET product it
  is, and the credit MET's licence requires. Forecast items hold no derived field, so their
  source says nothing of derived fields.

  Background:
    Given a MET Norway Weather API credential whose Contact is usable

  # Criterion 1
  Scenario: Every simplified item carries the full source
    Given Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221, Altitude 12 and Output Simplified
    And the clock reads 2026-12-03T21:18:29Z when the response is received
    And MET answers with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs for one input item
    Then each of the 83 output items has a source object with exactly these fields:
      | field         | value                                            |
      | fetchedAt     | an ISO 8601 UTC string for 2026-12-03T21:18:29Z  |
      | revalidatedAt | null                                             |
      | expires       | "2026-12-03T21:48:52Z"                           |
      | lastModified  | "2026-12-03T21:18:28Z"                           |
      | fromStore     | false                                            |
      | product       | "locationforecast/2.0"                           |
      | attribution   | "Data from MET Norway"                           |
      | licenceUrl    | "https://api.met.no/license_data.html"           |
    And no item's source holds derived or derivedNote

  # Criterion 2
  Scenario: The Raw item carries the same source
    Given Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221, Altitude 12 and Output Raw
    And the clock reads 2026-12-03T21:18:29Z when the response is received
    And MET answers with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs for one input item
    Then the single output item has a source object with exactly the fields and values of scenario 1
    And its source holds neither derived nor derivedNote

  # Criterion 3
  # The recorded response has Date 21:18:37 GMT, Age 1614, Last-Modified 20:51:43 GMT and
  # Expires 21:23:21 GMT.
  Scenario: fetchedAt is the receipt time, not a header
    Given Forecast Get with Detail Complete, Latitude 60.3913, Longitude 5.3221, Altitude 12 and Output Simplified
    And the clock reads 2026-12-03T21:18:40Z when the response is received
    And MET answers with test/fixtures/locationforecast/lf-complete-bergen.json
    When the node runs for one input item
    Then every one of the 84 output items has source.fetchedAt denoting 2026-12-03T21:18:40Z
    And source.expires is "2026-12-03T21:23:21Z"
    And source.lastModified is "2026-12-03T20:51:43Z"
    And source.product is "locationforecast/2.0"
    And source.revalidatedAt is null and source.fromStore is false

  # Criterion 4
  # The response is the one the issue describes for this criterion: status 200, the body of
  # test/fixtures/locationforecast/lf-compact-bergen.json, and only the headers
  # Content-Type application/json and Date Thu, 03 Dec 2026 21:18:28 GMT. The step definition
  # holds it, chosen by the name of this scenario.
  Scenario: Missing Expires and Last-Modified give null
    Given Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221, Altitude 12 and Output Simplified
    And the clock reads 2026-12-03T21:18:29Z when the response is received
    And MET answers with the response described above
    When the node runs for one input item
    Then every output item has source.expires null and source.lastModified null
    And source.fetchedAt denotes 2026-12-03T21:18:29Z
    And source.attribution is "Data from MET Norway" and source.licenceUrl is "https://api.met.no/license_data.html"
