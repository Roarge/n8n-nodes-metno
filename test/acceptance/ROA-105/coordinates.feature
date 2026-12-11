Feature: Every operation refuses a coordinate number in exponent form

  All scenarios use a usable credential and Output Simplified. A parameter given by an expression
  as the number x means that n8n gives the node the JavaScript number x, not a string, when the
  node reads the parameter. An input error is the kind that section 9 of the specification
  defines. MET answers any request with a recorded file means the body of that file served with
  the status and headers given in its .meta.json. Paired with input item n means that the output
  item's paired item points to input index n, counting from 0.

  # Criterion 1 (R-CO-03, R-CO-02)
  Scenario Outline: A coordinate number in exponent form sends no request
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "<resource>" and Operation "<operation>"
    And one input item with <input>
    And MET answers any request with <answer>
    When the node runs
    Then no request is sent
    And the node stops with an input error whose message is "<parameter> must be a finite number written with a dot as the decimal separator, such as 59.9139"

    Examples:
      | resource             | operation      | input                                                                                                                                         | parameter | answer                                                |
      | Forecast             | Get            | Latitude given by an expression as the number 5.55e-17, Longitude 5.3221 and Detail "Compact"                                                 | Latitude  | test/fixtures/locationforecast/lf-compact-bergen.json |
      | Forecast             | Get            | Latitude 60.3913, Longitude given by an expression as the number 1e-7 and Detail "Compact"                                                    | Longitude | test/fixtures/locationforecast/lf-compact-bergen.json |
      | Forecast             | Get            | Latitude given by an expression as the number 1e21, Longitude 5.3221 and Detail "Compact"                                                     | Latitude  | test/fixtures/locationforecast/lf-compact-bergen.json |
      | Nowcast              | Get            | Latitude given by an expression as the number 5.55e-17 and Longitude 5.3221                                                                   | Latitude  | test/fixtures/nowcast/nc-complete-bergen.json         |
      | Ocean Forecast       | Get            | Latitude given by an expression as the number 5.55e-17 and Longitude 4.5                                                                      | Latitude  | test/fixtures/oceanforecast/of-complete-sea.json      |
      | Subseasonal Forecast | Get            | Latitude given by an expression as the number 5.55e-17 and Longitude 5.3221                                                                   | Latitude  | test/fixtures/subseasonal/ss-complete-bergen.json     |
      | Sun and Moon         | Get Sun Events | Latitude given by an expression as the number 5.55e-17, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00"                               | Latitude  | test/fixtures/sunrise/sr-sun-bergen-winter.json       |
      | Air Quality          | Get            | Location Type "Coordinates", Latitude given by an expression as the number 5.55e-17, Longitude 5.3221 and Area Class "Basic Statistical Unit" | Latitude  | test/fixtures/airqualityforecast/aq-point-bergen.json |

  # Criterion 2 (R-CO-03, R-AL-03, R-TR-01)
  Scenario: Weather Alert Get Many refuses a coordinate number in exponent form
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Weather Alert" and Operation "Get Many"
    And one input item with Language "en", Latitude given by an expression as the number 5.55e-17 and Longitude 5.3221
    And MET answers any request with test/fixtures/metalerts/ma-current-en-bergen.json
    When the node runs
    Then no request is sent
    And the node stops with an input error whose message is "Latitude must be a finite number written with a dot as the decimal separator, such as 59.9139"

  Scenario: The alert trigger refuses a coordinate number in exponent form
    Given a MET Norway Weather Alert Trigger with Language "en", Latitude given by an expression as the number 5.55e-17, Longitude 5.3221 and an empty store
    And MET answers any request with test/fixtures/metalerts/ma-current-en-bergen.json
    When n8n polls the trigger
    Then no request is sent
    And the poll raises an input error whose message is "Latitude must be a finite number written with a dot as the decimal separator, such as 59.9139"

  # Criterion 3 (R-ER-11)
  Scenario: The first item is refused and the second still runs
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "Forecast" and Operation "Get"
    And two input items, the first with Latitude given by an expression as the number 5.55e-17, Longitude 5.3221 and Detail "Compact", and the second with Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail "Compact"
    And MET answers each request with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs
    Then exactly one request is sent, for the second input item
    And the first output item is exactly {"error": "Latitude must be a finite number written with a dot as the decimal separator, such as 59.9139"}, paired with input item 0
    And the remaining output items are the simplified items of lf-compact-bergen.json, each paired with input item 1
