Feature: Continue On Fail covers failures in reading an answer

  All scenarios use a usable credential and two input items, with Continue On Fail set. MET
  answers with a recorded file means the body of that file served with the status and headers
  given in its .meta.json. MET answers are given to the requests in the order they are sent. Air
  Quality uses Location Type Coordinates in both input items.

  What the first input item alone gives with Continue On Fail off is the result of a separate run
  of the node, with fresh static data, the same settings, only the first input item and Continue On
  Fail off, in which MET answers its request as the scenario answers the first request. When that
  run fails, the output items paired with input item 0 must be exactly one item with the key error
  and the message of that failure. When it does not fail, they must be the items it outputs.
  Paired with input item N means that the output item's paired item points to input index N.
  R-ER-11 and R-OUT-12.

  # Criterion 1 (R-ER-11, R-OUT-12)
  # lf-status holds only last_update and stands for a valid JSON answer that the simplified output
  # of each product cannot read.
  Scenario Outline: The second input item runs after the first answer fails
    Given a MET Norway Weather node with Resource "<resource>", Operation "<operation>", Output "Simplified" and Continue On Fail set
    When the node runs with two input items, the first with <first input> and the second with <second input>
    And MET answers the first request with the recorded response lf-status and the second with the recorded response <good answer>
    Then exactly 2 requests are sent
    And the output for input item 0 is what the first input item alone gives with Continue On Fail off
    And <count> output items follow, the simplified items of <good answer>, each paired with input item 1

    Examples:
      | resource             | operation       | first input                                                            | second input                                                           | good answer           | count |
      | Forecast             | Get             | Latitude 59.9139, Longitude 10.7522                                    | Latitude 60.3913, Longitude 5.3221, Altitude 12                        | lf-compact-bergen     | 83    |
      | Nowcast              | Get             | Latitude 59.9139, Longitude 10.7522                                    | Latitude 60.3913, Longitude 5.3221                                     | nc-complete-bergen    | 23    |
      | Subseasonal Forecast | Get             | Latitude 59.9139, Longitude 10.7522                                    | Latitude 60.3913, Longitude 5.3221, Altitude 12                        | ss-complete-bergen    | 26    |
      | Ocean Forecast       | Get             | Latitude 59.9, Longitude 4.5                                           | Latitude 60.4, Longitude 4.5                                           | of-complete-sea       | 195   |
      | Air Quality          | Get             | Latitude 59.9139, Longitude 10.7522                                    | Latitude 60.3913, Longitude 5.3221                                     | aq-point-bergen       | 57    |
      | Sun and Moon         | Get Sun Events  | Latitude 60.3913, Longitude 5.3221, Date "2026-12-05", Offset "+01:00" | Latitude 60.3913, Longitude 5.3221, Date "2026-12-04", Offset "+01:00" | sr-sun-bergen-winter  | 4     |
      | Sun and Moon         | Get Moon Events | Latitude 60.3913, Longitude 5.3221, Date "2026-12-05", Offset "+01:00" | Latitude 60.3913, Longitude 5.3221, Date "2026-12-04", Offset "+01:00" | sr-moon-bergen-winter | 4     |
      | Weather Alert        | Get Many        | Language "en", County "46"                                             | Language "en", Geographic Domain "marine"                              | ma-current-en-marine  | 29    |
      | Weather Alert        | Get Examples    | Language "no"                                                          | Language "en"                                                          | ma-example-en         | 5     |

  # Criterion 2 (R-ER-11, R-OUT-12)
  Scenario: Selected Fields after an answer it cannot read
    Given a MET Norway Weather node with Resource "Forecast", Operation "Get", Output "Selected Fields" with Fields "air_temperature" and Continue On Fail set
    When the node runs with two input items, the first with Latitude 59.9139, Longitude 10.7522 and the second with Latitude 60.3913, Longitude 5.3221, Altitude 12
    And MET answers the first request with the recorded response lf-status and the second with the recorded response lf-compact-bergen
    Then exactly 2 requests are sent
    And the output for input item 0 is what the first input item alone gives with Continue On Fail off
    And 83 output items follow, each with exactly the keys "air_temperature" and "source", each paired with input item 1

  # Criterion 3 (R-ER-11, R-OUT-12)
  # The first answer is described and not recorded: status 200, only the headers content-type
  # application/json, content-encoding br and content-length, and the body of lf-compact-bergen.json
  # as it is stored, uncompressed.
  Scenario: The second input item runs after an answer in an unknown encoding
    Given a MET Norway Weather node with Resource "Forecast", Operation "Get", Output "Raw" and Continue On Fail set
    When the node runs with two input items, the first with Latitude 59.9139, Longitude 10.7522 and the second with Latitude 60.3913, Longitude 5.3221, Altitude 12
    And MET answers the first request with the body of lf-compact-bergen and the header content-encoding "br", and the second with the recorded response lf-compact-bergen
    Then exactly 2 requests are sent
    And the output for input item 0 is what the first input item alone gives with Continue On Fail off
    And 1 output item follows, with data equal to the body of lf-compact-bergen, paired with input item 1
