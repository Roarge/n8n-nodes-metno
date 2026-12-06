Feature: Air Quality Get gives MET's air quality forecast for Norway, simplified per entry, with its own error shape

  All scenarios use the MET Norway Weather node with a usable credential. A recorded file is
  served with the status and headers of its .meta.json. Items are counted from 1 in output order.

  # Criterion 1 (R-AQ-01)
  Scenario Outline: Request by coordinates
    Given the Air Quality resource with operation Get and Location Type Coordinates
    And Latitude 60.3913, Longitude 5.3221 and area class <setting>
    And Variable empty
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/airqualityforecast/0.1/"
    And the query holds exactly lat=60.3913, lon=5.3221 and areaclass=<sent>

    Examples:
      | setting                     | sent       |
      | left at its default         | grunnkrets |
      | set to grunnkrets           | grunnkrets |
      | set to fylke                | fylke      |
      | set to kommune              | kommune    |
      | set to delomrade            | delomrade  |

  # Criterion 2 (R-AQ-01)
  Scenario: Request by station
    Given the Air Quality resource with operation Get and Location Type Station
    And Station "ABC123"
    And Variable empty
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/airqualityforecast/0.1/"
    And the query holds exactly station=ABC123

  # Criterion 3 (R-AQ-01)
  Scenario: Request with Variable
    Given the Air Quality resource with operation Get and Location Type Coordinates
    And Latitude 60.3913, Longitude 5.3221, the default area class and Variable "no2_concentration"
    When the node runs for one input item
    Then the query holds exactly lat=60.3913, lon=5.3221, areaclass=grunnkrets and filter_vars=no2_concentration
    And the query holds neither reftime nor show

  # Criterion 4 (R-AQ-02)
  Scenario: Operation description
    Given the node description of MET Norway Weather
    When the Air Quality resource's Get operation option is read
    Then its description says that MET states the availability and content of this product may change without notice
    And the description contains the words "without notice"

  # Criterion 5 (R-AQ-03)
  Scenario: Simplified hourly entry for Bergen
    Given the Air Quality resource with operation Get, Location Type Coordinates, Latitude 60.3913, Longitude 5.3221 and Output Simplified
    And MET answers with the recorded response test/fixtures/airqualityforecast/aq-point-bergen.json (status 200)
    When the node runs for one input item
    Then it outputs 57 items, one per entry of "data.time", in MET's order
    And the first item holds from "2026-12-03T18:00:00Z", to "2026-12-03T18:00:00Z" and reftime "2026-12-03T12:00:00Z"
    And the first item holds 37 variable fields, one per key of "variables" in that entry
    And the first item holds AQI 1.439693808555603 with units.AQI "1"
    And the first item holds no2_concentration 35.84809494018555 with units.no2_concentration "ug/m3"
    And the first item holds reasonVariables [] and reasonSources []

  # Criterion 6 (R-AQ-03)
  Scenario: Simplified daily entry for Bergen
    Given the Air Quality resource with operation Get, Location Type Coordinates, Latitude 60.3913, Longitude 5.3221 and Output Simplified
    And MET answers with the recorded response test/fixtures/airqualityforecast/aq-point-bergen.json (status 200)
    When the node runs for one input item
    Then item 56 holds from "2026-12-03T23:00:00Z" and to "2026-12-04T22:00:00Z"
    And item 56 holds 9 variable fields: AQI, AQI_no2, AQI_o3, AQI_pm10, AQI_pm25, no2_concentration, o3_concentration, pm10_concentration and pm25_concentration
    And item 56 holds AQI 1.705483317375183 with units.AQI "1" and o3_concentration 70.54833221435547 with units.o3_concentration "ug/m3"
    And item 56 has no field "reasonVariables" and no field "reasonSources"
    And item 57 holds from "2026-12-04T23:00:00Z" and to "2026-12-05T22:00:00Z"

  # Criterion 7 (R-AQ-03)
  Scenario: Entry with variables and sources in reason
    Given the Air Quality resource with operation Get, Location Type Coordinates, Latitude 60.3913, Longitude 5.3221 and Output Simplified
    And MET answers with status 200, content type application/json and the body of test/fixtures/airqualityforecast/aq-point-bergen.json with the first entry's "reason" replaced by {"variables": ["pm10_concentration"], "sources": ["traffic"]}
    When the node runs for one input item
    Then the first item holds reasonVariables ["pm10_concentration"] and reasonSources ["traffic"]

  # Criterion 8 (R-AQ-04)
  Scenario: Location fields for Bergen
    Given the Air Quality resource with operation Get, Location Type Coordinates, Latitude 60.3913, Longitude 5.3221 and Output Simplified
    And MET answers with the recorded response test/fixtures/airqualityforecast/aq-point-bergen.json (status 200), whose "meta.location" holds latitude "60.39130" and longitude "5.32210" as strings
    When the node runs for one input item
    Then every item holds locationName "Vaskerelven", areaclass "grunnkrets", areacode "46010130" and path "Vestland/Bergen/Bergen Sentrum/Vaskerelven"
    And every item holds latitude 60.3913 and longitude 5.3221, both numbers

  # Criterion 9 (R-AQ-05)
  Scenario: Point in Tokyo
    Given the Air Quality resource with operation Get, Location Type Coordinates, Latitude 35.6762 and Longitude 139.6503
    And MET answers with the recorded response test/fixtures/airqualityforecast/aq-point-tokyo.json (status 400, content type application/json, body {"detail":"unknown location: (139.6503,35.6762)"})
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is "configuration-invalid"
    And the message is "The location is outside the area covered by Air Quality"
    And the description names Norway as the area covered
    And the message is not "MET Norway did not accept the request parameters"

  # Criterion 10 (R-AQ-05)
  Scenario: 400 with a different detail
    Given the Air Quality resource with operation Get, Location Type Station and Station "ABC123"
    And MET answers with status 400, content type application/json and body {"detail":"station not found: ABC123"}
    When the node runs for one input item
    Then the item fails with an API error
    And the description contains "station not found: ABC123"
    And the message is not "The location is outside the area covered by Air Quality"
