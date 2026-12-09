Feature: Detail, Area Class and Language outside their options reach MET

  All scenarios use a usable credential and Output Simplified. A parameter given by an expression
  as a text means that n8n gives the node that text, as a string, when the node reads the parameter
  for that input item. An input error is the kind that section 9 of the specification defines. MET
  answers with a recorded file means the body of that file served with the status and headers
  given in its .meta.json. Paired with input item n means that the output item's paired item
  points to input index n, counting from 0.

  # Criterion 1 (R-FC-01, R-REQ-03)
  Scenario Outline: Forecast Get refuses a Detail that none of its options has
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Forecast" and Operation "Get"
    And one input item with Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail given by an expression as "<detail>"
    And MET answers any request with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs
    Then no request is sent
    And the node stops with an input error

    Examples:
      | detail                |
      | classic               |
      | status                |
      | ../../sunrise/3.0/sun |

  # Criterion 2 (R-AQ-01)
  Scenario Outline: Air Quality Get refuses an Area Class that none of its options has
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Air Quality" and Operation "Get"
    And one input item with Location Type "Coordinates", Latitude 60.3913, Longitude 5.3221 and Area Class given by an expression as "<area class>"
    And MET answers any request with test/fixtures/airqualityforecast/aq-point-bergen.json
    When the node runs
    Then no request is sent
    And the node stops with an input error

    Examples:
      | area class    |
      | postnummer    |
      | fylke,kommune |

  # Criterion 3 (R-AL-01)
  Scenario Outline: Weather Alert Get Many refuses a Language that none of its options has
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Weather Alert" and Operation "Get Many"
    And one input item with Geographic Domain "marine" and Language given by an expression as "<language>"
    And MET answers any request with test/fixtures/metalerts/ma-current-en-marine.json
    When the node runs
    Then no request is sent
    And the node stops with an input error

    Examples:
      | language |
      | de       |
      | sv       |

  # Criterion 4 (R-ER-11)
  Scenario Outline: The first item is refused and the second still runs
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "<resource>" and Operation "<operation>"
    And two input items, the first with <refused input> and the second with <good input>
    And MET answers each request with <answer>
    When the node runs
    Then exactly one request is sent, for the second input item
    And the first output item is exactly {"error": m}, paired with input item 0, where m is the message of the input error the node gives for the first input item alone with Continue On Fail off
    And the remaining output items are the simplified items of <answer>, each paired with input item 1

    Examples:
      | resource      | operation | refused input                                                                                                         | good input                                                                                             | answer                                                |
      | Forecast      | Get       | Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail given by an expression as "classic"                         | Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail "Compact"                                    | test/fixtures/locationforecast/lf-compact-bergen.json |
      | Air Quality   | Get       | Location Type "Coordinates", Latitude 60.3913, Longitude 5.3221 and Area Class given by an expression as "postnummer" | Location Type "Coordinates", Latitude 60.3913, Longitude 5.3221 and Area Class "Basic Statistical Unit" | test/fixtures/airqualityforecast/aq-point-bergen.json |
      | Weather Alert | Get Many  | Geographic Domain "marine" and Language given by an expression as "de"                                                 | Geographic Domain "marine" and Language "en"                                                            | test/fixtures/metalerts/ma-current-en-marine.json     |
