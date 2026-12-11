Feature: A parameter whose expression resolves to null counts as left empty

  All scenarios use a usable credential and Output Simplified. A parameter set to an expression
  that resolves to null means that n8n gives the node null when it reads that parameter for that
  input item. Left empty means the parameter is not set and keeps its default. Input error is the
  kind that section 9 of the specification defines. MET answers with a recorded file means the
  body of that file served with the status and headers given in its .meta.json. Paired with input
  item n means that the output item's paired item points to input index n, counting from 0.

  # Criterion 1 (R-AL-10, R-AQ-01, R-REQ-03)
  Scenario Outline: An optional parameter whose expression resolves to null is not sent as null
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "<resource>" and Operation "<operation>"
    And one input item with <parameter> set to an expression that resolves to null<settings>
    And MET answers with <answer>
    When the node runs
    Then exactly one request is sent
    And its path is <path> and its query holds exactly <query>, in any order
    And the node outputs the simplified items of <answer> and does not fail

    Examples:
      | resource      | operation    | parameter | settings                                                                                                  | answer                                                | path                        | query                                            |
      | Weather Alert | Get Examples | Language  |                                                                                                           | test/fixtures/metalerts/ma-example-en.json            | /metalerts/2.0/example.json | lang=en                                          |
      | Air Quality   | Get          | Variable  | , Location Type "Coordinates", Latitude 60.3913, Longitude 5.3221 and Area Class "Basic Statistical Unit" | test/fixtures/airqualityforecast/aq-point-bergen.json | /airqualityforecast/0.1/    | lat=60.3913, lon=5.3221 and areaclass=grunnkrets |

  # Criterion 2 (R-AL-07, R-TD-01, R-AQ-01)
  Scenario Outline: A required parameter whose expression resolves to null sends no request
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "<resource>" and Operation "<operation>"
    And one input item with <parameter> set to an expression that resolves to null<settings>
    And MET answers any request with <answer>
    When the node runs
    Then no request is sent
    And the node stops with the same input error, with the same message, as it gives for <parameter> left empty<settings>

    Examples:
      | resource      | operation | parameter       | settings                    | answer                                                |
      | Weather Alert | Get       | Alert ID or URL |                             | test/fixtures/metalerts/ma-cap-first-alert.xml        |
      | Tide          | Get       | Harbour         |                             | test/fixtures/tidalwater/tw-harbor-oslo.txt           |
      | Air Quality   | Get       | Station         | and Location Type "Station" | test/fixtures/airqualityforecast/aq-point-bergen.json |

  # Criterion 3 (R-ER-11)
  Scenario: The first item is refused and the second still runs
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "Tide" and Operation "Get"
    And two input items, the first with Harbour set to an expression that resolves to null and the second with Harbour "oslo"
    And MET answers each request with test/fixtures/tidalwater/tw-harbor-oslo.txt
    When the node runs
    Then exactly one request is sent, for the second input item
    And the first output item is exactly {"error": m}, paired with input item 0, where m is the message of the input error the node gives for the first input item alone with Continue On Fail off
    And the remaining output items are the simplified items of tw-harbor-oslo.txt, each paired with input item 1
