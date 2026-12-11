Feature: Geographic Domain and the Language of Get Examples and the trigger reach MET unchecked

  All scenarios use a usable credential and Output Simplified. A parameter given by an expression
  as a text means that n8n gives the node that text, as a string, when the node reads the parameter,
  as it does for an expression that resolves to the text. An input error is the kind that section 9
  of the specification defines, and for the trigger it is a NodeOperationError raised by poll. MET
  answers any request with a recorded file means the body of that file served with the status and
  headers given in its .meta.json. Paired with input item n means that the output item's paired
  item points to input index n, counting from 0. A trigger with an empty store has no static data,
  so its next poll is its first.

  # Criterion 1 (R-AL-01)
  Scenario Outline: Weather Alert Get Many refuses a Geographic Domain that none of its options has
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Weather Alert" and Operation "Get Many"
    And one input item with Language "en" and Geographic Domain given by an expression as "<domain>"
    And MET answers any request with test/fixtures/metalerts/ma-current-en-marine.json
    When the node runs
    Then no request is sent
    And the node stops with an input error

    Examples:
      | domain      |
      | sea         |
      | land,marine |

  # Criterion 2 (R-AL-10, R-AL-01)
  Scenario Outline: Weather Alert Get Examples refuses a Language that none of its options has
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Weather Alert" and Operation "Get Examples"
    And one input item with Language given by an expression as "<language>"
    And MET answers any request with test/fixtures/metalerts/ma-example-en.json
    When the node runs
    Then no request is sent
    And the node stops with an input error

    Examples:
      | language |
      | de       |
      | sv       |

  # Criterion 3 (R-ER-11)
  Scenario Outline: The first item is refused and the second still runs
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "Weather Alert" and Operation "<operation>"
    And two input items, the first with <refused input> and the second with <good input>
    And MET answers each request with <answer>
    When the node runs
    Then exactly one request is sent, for the second input item
    And the first output item is exactly {"error": m}, paired with input item 0, where m is the message of the input error the node gives for the first input item alone with Continue On Fail off
    And the remaining output items are the simplified items of <answer>, each paired with input item 1

    Examples:
      | operation    | refused input                                                       | good input                                   | answer                                            |
      | Get Many     | Language "en" and Geographic Domain given by an expression as "sea" | Language "en" and Geographic Domain "marine" | test/fixtures/metalerts/ma-current-en-marine.json |
      | Get Examples | Language given by an expression as "de"                             | Language "en"                                | test/fixtures/metalerts/ma-example-en.json        |

  # Criterion 4 (R-TR-01, R-AL-01, R-TR-06)
  Scenario Outline: The trigger refuses a filter that none of its options has
    Given a MET Norway Weather Alert Trigger with <settings>, Include Alerts Active at Start off and an empty store
    And MET answers any request with test/fixtures/metalerts/ma-current-en.json
    When n8n polls the trigger
    Then no request is sent
    And the poll raises an input error

    Examples:
      | settings                                                            |
      | Language given by an expression as "de"                             |
      | Language "en" and Geographic Domain given by an expression as "sea" |

  # Criterion 5 (R-TR-07, R-AL-01)
  Scenario: Testing the trigger with a Language that none of its options has
    Given a MET Norway Weather Alert Trigger with Language given by an expression as "de" and an empty store
    And MET answers any request with test/fixtures/metalerts/ma-example-en.json
    When the trigger runs in manual mode
    Then no request is sent
    And the run raises an input error
