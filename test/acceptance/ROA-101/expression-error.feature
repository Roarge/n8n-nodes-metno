Feature: Continue On Fail covers an expression in Output or Fields that cannot be resolved

  All scenarios use a usable credential and two input items. MET answers with a recorded file means
  the body of that file served with the status and headers given in its .meta.json. Paired with
  input item N means that the output item's paired item points to input index N, counting from 0.

  The expression error is an ExpressionError from n8n-workflow, made with the message invalid
  syntax, the description The expression could not be resolved and the option parameter set to the
  name of the parameter being read, output or fields.

  # Criterion 3 (R-ER-11, R-OUT-12)
  Scenario: The expression error from Fields gives an error item and the second input item still runs
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "Forecast", Operation "Get", Detail "Compact" and Output "Selected Fields"
    And two input items, the first with Latitude 59.9139 and Longitude 10.7522 and a Fields that throws the expression error when it is read, and the second with Latitude 60.3913, Longitude 5.3221, Altitude 12 and Fields "air_temperature"
    And MET answers the request of the second item with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs
    Then exactly one request is sent, for the second input item
    And the first output item is exactly {"error": "invalid syntax"}, paired with input item 0
    And 83 output items follow, each with exactly the keys "air_temperature" and "source", each paired with input item 1

  # Criterion 4 (R-ER-11, R-OUT-12)
  Scenario: The expression error from Output gives an error item and the second input item still runs
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "Forecast", Operation "Get" and Detail "Compact"
    And two input items, the first with Latitude 59.9139 and Longitude 10.7522 and an Output that throws the expression error when it is read, and the second with Latitude 60.3913, Longitude 5.3221, Altitude 12 and Output "Simplified"
    And MET answers the request of the second item with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs
    Then exactly one request is sent, for the second input item
    And the first output item is exactly {"error": "invalid syntax"}, paired with input item 0
    And the remaining output items are the simplified items of lf-compact-bergen.json, each paired with input item 1
