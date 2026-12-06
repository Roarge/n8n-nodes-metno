Feature: Weather Alert Get Many with filters and simplified output

  Get Many fetches MET's current weather alerts with optional filters. In Simplified output each
  alert becomes one flat item with MET's properties, the alert period and a link to its CAP file.
  Geometry is added only when Include Geometry is on, and altitude and ceiling are left out.
  The source field of each item is covered by ROA-13 and is not checked here.

  # Criterion 1
  # The response is the one the issue describes. It is not recorded.
  Scenario: Get Many with default settings
    Given the Weather Alert resource with operation Get Many, Language left at its default and every filter left empty
    And MET answers with status 200, content type application/json and the body {"features":[],"lang":"en","lastChange":"2026-12-03T21:19:47+00:00","type":"FeatureCollection"}
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/metalerts/2.0/current.json"
    And the query holds exactly lang=en

  # Criterion 2
  # The response is the one the issue describes. It is not recorded.
  Scenario: Get Many with every filter set
    Given the Weather Alert resource with operation Get Many
    And Language "no", Event "gale", Incident Name "storm1", Geographic Domain "marine", County "46", Latitude 60.3913, Longitude 5.3221 and Risk Matrix Colour yellow
    And MET answers with status 200, content type application/json and the body {"features":[],"lang":"no","lastChange":"2026-12-03T21:20:00+00:00","type":"FeatureCollection"}
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/metalerts/2.0/current.json"
    And the query holds exactly lang=no, event=gale, incidentName=storm1, geographicDomain=marine, county=46, lat=60.3913, lon=5.3221 and riskMatrixColor=yellow, in any order
    And the query holds no sort parameter

  # Criterion 3
  Scenario: Simplified marine alerts in English
    Given the Weather Alert resource with operation Get Many and Output Simplified
    And Language "en" and Geographic Domain "marine"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-en-marine.json (status 200)
    When the node runs for one input item
    Then the query holds exactly lang=en and geographicDomain=marine
    And it outputs 29 items, one per feature, in MET's order
    And the first item holds:
      | field             | value                                                                                    |
      | id                | 2.49.0.1.578.0.20261203191020.068                                                        |
      | area              | Froeya - Roervik                                                                         |
      | event             | gale                                                                                     |
      | awareness_level   | 2; yellow; Moderate                                                                      |
      | type              | Update                                                                                   |
      | lang              | en                                                                                       |
      | intervalStart     | 2026-12-02T17:00:00+00:00                                                                |
      | intervalEnd       | 2026-12-04T18:00:00+00:00                                                                |
      | capUrl            | https://api.met.no/weatherapi/metalerts/2.0/current?cap=2.49.0.1.578.0.20261203191020.068 |
    And the first item holds county as an empty list
    And no item has a field named resources or geometry

  # Criterion 4
  Scenario: Simplified land alert with a map image resource
    Given the Weather Alert resource with operation Get Many and Output Simplified
    And Language "no"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter.json (status 200)
    When the node runs for one input item
    Then it outputs 31 items
    And the item with id "2.49.0.1.578.0.20261203085756.068" holds:
      | field         | value                                                                                    |
      | area          | Indre deler av Salten, Ofoten og Sør-Troms                                               |
      | lang          | no                                                                                       |
      | intervalStart | 2026-12-03T23:00:00+00:00                                                                |
      | intervalEnd   | 2026-12-05T03:00:00+00:00                                                                |
      | capUrl        | https://api.met.no/weatherapi/metalerts/2.0/current?cap=2.49.0.1.578.0.20261203085756.068 |
    And that item holds county ["18", "55"] and municipality ["1806", "1845", "1853", "1875", "5516", "5518", "5520", "5522"], as lists of strings

  # Criterion 5
  Scenario: Simplified English alerts without altitude and ceiling
    Given the Weather Alert resource with operation Get Many and Output Simplified
    And Language "en"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-en.json (status 200)
    When the node runs for one input item
    Then it outputs 37 items
    And no item has a field named altitude_above_sea_level or ceiling_above_sea_level
    And the item with id "2.49.0.1.578.0.261203220000.0847_1_0" holds eventEndingTime "2026-12-04T22:00:00+00:00" and title "Gale Force, C4, 04 December 18:00 UTC to 04 December 22:00 UTC."
    And that item holds web exactly as MET sent it, a newline and six spaces, then "https://www.met.no/vaer-og-klima/Ekstremvaervarsler-og-andre-farevarsler", then a newline and four spaces

  # Criterion 6
  Scenario: Include Geometry default
    Given the Weather Alert resource with operation Get Many
    When the node's parameters are read
    Then Include Geometry is a boolean whose default is false

  # Criterion 6
  Scenario: Include Geometry switched on
    Given the Weather Alert resource with operation Get Many, Output Simplified and Include Geometry on
    And Language "no"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter.json (status 200)
    When the node runs for one input item
    Then every one of the 31 items holds geometry deeply equal to the geometry of its feature
    And the first item's geometry has type "MultiPolygon" and its first position is [8.1958, 63.7878]
    And the second item's geometry has type "Polygon"

  # Criterion 7
  Scenario: County 99
    Given the Weather Alert resource with operation Get Many and Output Simplified
    And Language "no" and County "99"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-county99.json (status 200, empty features)
    When the node runs for one input item
    Then the query holds exactly lang=no and county=99
    And the node outputs no items
    And the item does not fail

  # Criterion 8
  # The second Then step is checked by review. The test only checks that there is a description.
  Scenario: County description
    Given the Weather Alert resource with operation Get Many
    When the description of the County parameter is read
    Then it contains "no alerts"
    And it says that a county code MET does not know gives no alerts rather than a refusal

  # Criterion 9
  Scenario: Language parameter
    Given the Weather Alert resource with operation Get Many
    When the node's parameters are read
    Then Language offers exactly the values "en" and "no"
    And its default is "en"
    And its description contains "Frøya" and "Froeya"
