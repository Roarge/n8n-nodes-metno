Feature: Alert awareness level and type as separate fields

  In Simplified output each Weather Alert Get Many item carries, besides MET's awareness_level and
  awareness_type, the level number, the colour, the level name, the type number and the type name
  as fields of their own. Numbers are numbers and MET's words are kept as sent (R-AL-05).

  # Criterion 1
  Scenario: First English marine alert
    Given the Weather Alert resource with operation Get Many and Output Simplified
    And Language "en" and Geographic Domain "marine"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-en-marine.json (status 200)
    When the node runs for one input item
    Then the first item, id "2.49.0.1.578.0.20261203191020.068", holds:
      | field              | value    | type   |
      | awarenessLevel     | 2        | number |
      | awarenessColour    | yellow   | string |
      | awarenessLevelName | Moderate | string |
      | awarenessTypeId    | 1        | number |
      | awarenessTypeName  | Wind     | string |

  # Criterion 2
  Scenario: Orange rain alert in Norwegian
    Given the Weather Alert resource with operation Get Many and Output Simplified
    And Language "no"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter.json (status 200)
    When the node runs for one input item
    Then the item with id "2.49.0.1.578.0.20261203085756.068" holds awarenessLevel 3, awarenessColour "orange", awarenessLevelName "Severe", awarenessTypeId 10 and awarenessTypeName "rain"
    And awarenessLevel and awarenessTypeId are numbers, not strings

  # Criterion 3
  Scenario: Green wind update
    Given the Weather Alert resource with operation Get Many and Output Simplified
    And Language "no"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json (status 200)
    When the node runs for one input item
    Then the item with id "2.49.0.1.578.0.261203220000.0852_1_0" holds awarenessLevel 1, awarenessColour "green", awarenessLevelName "Minor", awarenessTypeId 1 and awarenessTypeName "Wind"

  # Criterion 4
  Scenario: Example alerts with unusual type names
    Given the Weather Alert resource with operation Get Many and Output Simplified
    And Language "en"
    And MET answers with status 200, content type application/json and the body of test/fixtures/metalerts/ma-example-en.json
    When the node runs for one input item
    Then the items hold, by id:
      | id                                 | awarenessLevel | awarenessColour | awarenessLevelName | awarenessTypeId | awarenessTypeName |
      | 2.49.0.1.578.0.20240319110603.082  | 2              | yellow          | Moderate           | 8               | forest-fire       |
      | 2.49.0.1.578.0.20240319110441.085  | 2              | yellow          | Moderate           | 2               | snow-ice          |
      | 2.49.0.1.578.0.20240313092545.058  | 2              | yellow          | Moderate           | 13              | rain-flood        |
      | 2.49.0.1.578.0.20240313091818.069  | 2              | yellow          | Moderate           | 3               | Thunderstorm      |
      | 2.49.0.1.578.0.20240313090115.099  | 3              | orange          | Severe             | 13              | rain-flood        |

  # Criterion 5
  Scenario: All alerts of a feed
    Given the Weather Alert resource with operation Get Many and Output Simplified
    And Language "no"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json (status 200)
    When the node runs for one input item
    Then each of the 37 items holds awarenessLevel, awarenessColour, awarenessLevelName, awarenessTypeId and awarenessTypeName
    And for each item, awarenessLevel, awarenessColour and awarenessLevelName joined with "; " give back that feature's awareness_level
    And for each item, awarenessTypeId and awarenessTypeName joined with "; " give back that feature's awareness_type
