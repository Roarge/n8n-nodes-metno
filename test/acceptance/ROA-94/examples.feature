Feature: Include Geometry for Weather Alert Get Examples

  # ROA-94. R-OUT-11, R-AL-10, R-CA-02, R-CA-05, R-CA-06. See README.md in this directory.
  # All scenarios use a usable credential and one MET Norway Weather node. MET answers with a
  # recorded file means the body of that file served with the status and headers given in its
  # .meta.json. In scenario 3 the node's static data is kept from one run to the next.

  # Criterion 1 (R-OUT-11)
  Scenario Outline: The parameters shown for Get Examples
    Given a MET Norway Weather node with Resource "Weather Alert", Operation "Get Examples" and Output "<output>"
    When the parameters it shows are listed, leaving out Resource and Operation
    Then they are exactly <parameters>, in any order
    And Include Geometry is a boolean whose default is false
    And its name is "includeGeometry"
    And its description is "Whether to add the geometry of each alert to its simplified item, e.g. for a map. Geometries are large."

    Examples:
      | output          | parameters                                    |
      | Simplified      | Output, Include Geometry and Language         |
      | Raw             | Output, Include Geometry and Language         |
      | Selected Fields | Output, Fields, Include Geometry and Language |

  # Criterion 2 (R-OUT-11, R-AL-10)
  Scenario: Example alerts in English with Include Geometry on
    Given the Weather Alert resource with operation Get Examples, Output Simplified and Include Geometry on
    And Language "en"
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json (status 200)
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/metalerts/2.0/example.json"
    And the query holds exactly lang=en
    And it outputs 5 items, one per feature, in MET's order
    And every one of the 5 items holds geometry deeply equal to the geometry of its feature
    And the first item's geometry has type "Polygon" and its first position is [10.579112, 65.471135]
    And no item has a field named resources, altitude_above_sea_level or ceiling_above_sea_level

  # Criterion 3 (R-CA-02, R-CA-05, R-CA-06, R-OUT-11)
  Scenario: Include Geometry switched on between two runs
    Given the Weather Alert resource with operation Get Examples and Output Simplified
    And Language "en"
    And the clock reads 2026-12-03T21:50:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json (status 200)
    When the node runs for one input item
    Then exactly one request is sent
    And it outputs 5 items, one per feature, in MET's order
    And no item has a field named geometry
    When the clock reads 2026-12-03T21:55:00Z
    And Include Geometry is switched on
    And the node runs for one input item
    Then no request is sent
    And it outputs 5 items, one per feature, in MET's order
    And every one of the 5 items holds geometry deeply equal to the geometry of its feature
    And every item holds source.fromStore true
