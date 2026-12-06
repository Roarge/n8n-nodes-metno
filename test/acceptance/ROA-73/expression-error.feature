Feature: An error raised while reading a parameter keeps its description

  All scenarios use a usable credential and Output Simplified. MET answers with a recorded file
  means the body of that file served with the status and headers given in its .meta.json. Paired
  with input item n means that the output item's paired item points to input index n, counting
  from 0. The expression error is an ExpressionError from n8n-workflow, made with the message
  invalid syntax, the description The expression for Latitude could not be resolved and the
  option parameter set to latitude, which n8n-workflow keeps in the error's context.

  # Criterion 1 (R-ER-11)
  Scenario: An expression error from Latitude stops the node unchanged
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Forecast", Operation "Get" and Detail "Compact"
    And reading Latitude for input item 0 throws the expression error
    When the node runs for one input item
    Then no request is sent
    And the node stops with the very object that reading Latitude threw
    And that error's class is ExpressionError, its description is "The expression for Latitude could not be resolved" and its context's parameter is "latitude"

  # Criterion 2 (R-ER-11)
  Scenario: The expression error of the first item gives an error item and the second still runs
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "Forecast", Operation "Get" and Detail "Compact"
    And two input items, the first whose Latitude throws the expression error when it is read, and the second with Latitude 60.3913, Longitude 5.3221 and Altitude 12
    And MET answers the request of the second item with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs
    Then exactly one request is sent, for the second input item
    And the first output item is exactly {"error": "invalid syntax"}, paired with input item 0
    And the remaining output items are the simplified items of lf-compact-bergen.json, each paired with input item 1
