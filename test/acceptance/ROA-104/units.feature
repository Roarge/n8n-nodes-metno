Feature: Selected Fields keeps the unit of every field in units

  All scenarios use a usable credential, Continue On Fail off and one input item. MET answers with
  a recorded file means the body of that file served with the status and headers given in its
  .meta.json. Fields are given in the order written, and has exactly the keys ignores their order.
  Units exactly compares the units object as JSON, whatever the order of its entries.

  # Criterion 1 (R-OUT-03, R-OUT-08)
  Scenario: Forecast with units and three fields, one without a unit
    Given a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail "Compact"
    And Output "Selected Fields" with Fields "air_temperature", "next_1_hours_precipitation_amount", "next_1_hours_symbol_code" and "units"
    When the node runs and MET answers with the recorded response test/fixtures/locationforecast/lf-compact-bergen.json
    Then the node outputs 83 items, one per time step in the file
    And the first item has exactly the keys "air_temperature", "next_1_hours_precipitation_amount", "next_1_hours_symbol_code", "units" and "source"
    And the first item has units exactly {"air_temperature": "celsius", "next_1_hours_precipitation_amount": "mm"}
    And the last item has exactly the keys "air_temperature", "units" and "source"
    And the last item has units exactly {"air_temperature": "celsius"}

  # Criterion 2 (R-OUT-03, R-OUT-08, R-AQ-03, R-TD-04)
  Scenario Outline: One field with units
    Given a MET Norway Weather node with Resource "<resource>", Operation "Get" and <settings>
    And Output "Selected Fields" with Fields "<field>" and "units"
    When the node runs and MET answers with the recorded response <answer>
    Then the node outputs the same number of items as with Output "Simplified"
    And every item has exactly the keys "<field>", "units" and "source"
    And every item has units exactly {"<field>": "<unit>"}

    Examples:
      | resource    | settings                                                                                       | field | unit | answer                                                 |
      | Air Quality | Location Type "Coordinates", Latitude 60.3913, Longitude 5.3221 and Area Class "Basic Statistical Unit" | AQI   | 1    | test/fixtures/airqualityforecast/aq-point-bergen.json |
      | Tide        | Harbour "oslo"                                                                                 | total | m    | test/fixtures/tidalwater/tw-harbor-oslo.txt           |

  # Criterion 3 (R-OUT-03)
  Scenario: Fields without units
    Given the node of scenario 1
    And Output "Selected Fields" with Fields "air_temperature" and "next_1_hours_precipitation_amount"
    When the node runs and MET answers with the recorded response test/fixtures/locationforecast/lf-compact-bergen.json
    Then no item has the key "units"
