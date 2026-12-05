Feature: Ocean Forecast Get with the inland case and snapped coordinates

  All scenarios use the MET Norway Weather node with a usable credential, for one input item.
  A recorded file is served with the status and headers of its .meta.json.

  # Criterion 1 (R-OC-01)
  Scenario: Ocean forecast request west of Bergen
    Given the Ocean Forecast resource with operation Get
    And Latitude 60.4 and Longitude 4.5
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/oceanforecast/2.0/complete"
    And the query holds exactly lat=60.4 and lon=4.5

  # Criterion 2 (R-OC-01)
  Scenario: Simplified ocean forecast at sea
    Given the Ocean Forecast resource with operation Get, Latitude 60.4, Longitude 4.5 and Output Simplified
    And MET answers with the recorded response test/fixtures/oceanforecast/of-complete-sea.json (status 200)
    When the node runs for one input item
    Then it outputs 195 items, one per entry of "properties.timeseries", in MET's order
    And the first item holds time "2026-12-03T21:00:00Z" and these values:
      | field                           | value | unit    |
      | sea_water_temperature           | 9.4   | celsius |
      | sea_surface_wave_height         | 2     | m       |
      | sea_surface_wave_from_direction | 282.7 | degrees |
      | sea_water_speed                 | 0.2   | m/s     |
      | sea_water_to_direction          | 330.7 | degrees |
    And the unit of each field is found under that field's name in the item's "units"
    And the first item has no field "altitude"
    And the last item holds time "2026-12-11T23:00:00Z" and sea_water_temperature 9.6

  # Criterion 3 (R-OC-03)
  Scenario: MET moves the point to the nearest sea point
    Given the Ocean Forecast resource with operation Get, Latitude 60.4, Longitude 4.5 and Output Simplified
    And MET answers with the recorded response test/fixtures/oceanforecast/of-complete-sea.json (status 200), whose geometry is [4.5142, 60.393]
    When the node runs for one input item
    Then every item holds latitude 60.393 and longitude 4.5142
    And every item holds requestedLatitude 60.4 and requestedLongitude 4.5
    And every item holds snapped true

  # Criterion 4 (R-OC-03)
  Scenario: Returned point equals the point sent
    Given the Ocean Forecast resource with operation Get, Latitude 60.40004, Longitude 4.50001 and Output Simplified
    And MET answers with status 200, content type application/json and the body of test/fixtures/oceanforecast/of-complete-sea.json with "geometry.coordinates" set to [4.5, 60.4]
    When the node runs for one input item
    Then the request query holds exactly lat=60.4 and lon=4.5
    And every item holds latitude 60.4, longitude 4.5, requestedLatitude 60.4 and requestedLongitude 4.5
    And every item holds snapped false

  # Criterion 5 (R-OC-02)
  Scenario: Inland point in Simplified output
    Given the Ocean Forecast resource with operation Get, Latitude 61.5, Longitude 9.5 and Output Simplified
    And MET answers with the recorded response test/fixtures/oceanforecast/of-complete-inland.json (status 200), whose "properties.meta.error" is "no data at the given location" and whose "properties.timeseries" is empty
    When the node runs for one input item
    Then the item fails with an input error
    And the failure cause is "configuration-invalid"
    And the message is "There is no ocean forecast for this location"
    And the description advises choosing a point at sea or nearer the coast
    And no items are output

  # Criterion 6 (R-OC-02)
  Scenario: Inland point in Raw output
    Given the Ocean Forecast resource with operation Get, Latitude 61.5, Longitude 9.5 and Output Raw
    And MET answers with the recorded response test/fixtures/oceanforecast/of-complete-inland.json (status 200)
    When the node runs for one input item
    Then the node does not fail
    And it outputs one item whose "data.properties.meta.error" is "no data at the given location"

  # Criterion 7 (R-OUT-06)
  Scenario Outline: The source of an ocean item names the derived field
    Given the Ocean Forecast resource with operation Get, Latitude 60.4, Longitude 4.5 and Output Simplified
    And MET answers with <response>
    When the node runs for one input item
    Then every item holds snapped <snapped>
    And each item's source.derived is exactly ["snapped"]
    And each item's source.derivedNote is exactly "Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway."

    Examples:
      | response                                                                                       | snapped |
      | the recorded response test/fixtures/oceanforecast/of-complete-sea.json (status 200)            | true    |
      | status 200, content type application/json and the body of test/fixtures/oceanforecast/of-complete-sea.json with "geometry.coordinates" set to [4.5, 60.4] | false   |

  # Criterion 8 (R-ER-04)
  Scenario: Ocean forecast for a point in the Gulf of Guinea
    Given the Ocean Forecast resource with operation Get, Latitude 1, Longitude 1 and Output Simplified
    And MET answers with the recorded response test/fixtures/oceanforecast/of-complete-outside.txt (status 422, X-ErrorClass Outsidegeographicarea)
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is "configuration-invalid"
    And the message is "The location is outside the area covered by Ocean Forecast"
    And the description names the seas of Northern and Western Europe as the coverage
