Feature: Values refused before a request follow Continue On Fail

  Every scenario uses a usable credential and Output Simplified. MET answers with a recorded file
  means the body of that file served with the status and headers given in its .meta.json. An
  input error is the kind that section 9 of the specification defines. Paired with input item n
  means that the output item's paired item points to input index n, counting from 0.

  # Criterion 1 (R-ER-11, R-AL-02, R-AL-03)
  Scenario Outline: The first item is refused and the second still runs
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "<resource>" and Operation "<operation>"
    And two input items, the first with <refused input> and the second with <good input>
    And MET answers the request of the second item with <answer>
    When the node runs
    Then exactly one request is sent, for the second input item
    And the first output item is exactly {"error": m}, paired with input item 0, where m is the message of the input error the node gives for the first item with Continue On Fail off
    And the remaining output items are the simplified items of <answer>, each paired with input item 1

    Examples:
      | resource      | operation      | refused input                                                        | good input                                                                | answer                                                |
      | Weather Alert | Get Many       | Language "en" and County "4a"                                        | Language "en" and Geographic Domain "marine"                              | test/fixtures/metalerts/ma-current-en-marine.json     |
      | Weather Alert | Get Many       | Language "en", Latitude 60.3913 and Longitude left empty             | Language "en" and Geographic Domain "marine"                              | test/fixtures/metalerts/ma-current-en-marine.json     |
      | Forecast      | Get            | Latitude 91, Longitude 5.3221 and Detail "Compact"                   | Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail "Compact"      | test/fixtures/locationforecast/lf-compact-bergen.json |
      | Nowcast       | Get            | Latitude 60.3913 and Longitude 181                                   | Latitude 60.3913 and Longitude 5.3221                                     | test/fixtures/nowcast/nc-complete-bergen.json         |
      | Sun and Moon  | Get Sun Events | Latitude 91, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00" | Latitude 60.3913, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00" | test/fixtures/sunrise/sr-sun-bergen-winter.json       |

  # Criterion 2 (R-ER-11)
  # The issue's step "the node and the two input items of a row of scenario 1" is written out as
  # the two steps of scenario 1 that set them, and every row of scenario 1 is run.
  Scenario Outline: The refused item stops the node as before
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "<resource>" and Operation "<operation>"
    And two input items, the first with <refused input> and the second with <good input>
    When the node runs
    Then no request is sent
    And the node stops with the input error for the first item

    Examples:
      | resource      | operation      | refused input                                                        | good input                                                                |
      | Weather Alert | Get Many       | Language "en" and County "4a"                                        | Language "en" and Geographic Domain "marine"                              |
      | Weather Alert | Get Many       | Language "en", Latitude 60.3913 and Longitude left empty             | Language "en" and Geographic Domain "marine"                              |
      | Forecast      | Get            | Latitude 91, Longitude 5.3221 and Detail "Compact"                   | Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail "Compact"      |
      | Nowcast       | Get            | Latitude 60.3913 and Longitude 181                                   | Latitude 60.3913 and Longitude 5.3221                                     |
      | Sun and Moon  | Get Sun Events | Latitude 91, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00" | Latitude 60.3913, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00" |

  # Criterion 3 (R-AL-01, R-AL-02, R-AL-03)
  Scenario Outline: A filter whose expression resolves to null is not sent
    Given Weather Alert Get Many with Language "en" and Geographic Domain "marine"
    And <filter> set to an expression that resolves to null
    And MET answers with test/fixtures/metalerts/ma-current-en-marine.json
    When the node runs for one input item
    Then exactly one request is sent
    And its query holds exactly lang=en and geographicDomain=marine, in any order
    And the node outputs the simplified items of ma-current-en-marine.json and does not fail

    Examples:
      | filter                       |
      | County                       |
      | Event                        |
      | Incident Name                |
      | Latitude and Longitude, both |

  Scenario: A null Longitude with a Latitude is half a point
    Given Weather Alert Get Many with Language "en", Latitude 60.3913 and Longitude set to an expression that resolves to null
    When the node runs for one input item
    Then no request is sent
    And the item fails with the same input error and message as for Latitude 60.3913 with Longitude left empty

  # Criterion 4 (R-AL-02, R-AL-11)
  Scenario: County description
    Given Weather Alert Get Many
    When the description of the County parameter is read
    Then it is exactly "The county code, one or two digits such as 3 or 46. One digit is sent with a leading zero, so 3 goes out as 03. A county code MET does not know gives no alerts rather than a refusal."
