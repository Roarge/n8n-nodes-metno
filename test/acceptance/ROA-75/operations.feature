Feature: Operation values and action labels as the specification gives them

  All scenarios use a usable credential. MET answers with a recorded file means the body of that
  file served with the status and headers given in its .meta.json.

  # Criterion 1 (R-UI-01)
  Scenario Outline: The Operation option of a resource
    Given a MET Norway Weather node with Resource "<resource>"
    When the options of its Operation parameter are read
    Then it offers the option "<operation>" with value "<value>" and action "<action>"

    Examples:
      | resource       | operation       | value         | action                                   |
      | Weather Alert  | Get Many        | getAll        | Get many current weather alerts          |
      | Sun and Moon   | Get Sun Events  | getSunEvents  | Get sun events for a location and date   |
      | Sun and Moon   | Get Moon Events | getMoonEvents | Get moon events for a location and date  |
      | Ocean Forecast | Get             | get           | Get an ocean forecast for a point at sea |

  # Criterion 1 (R-UI-01)
  Scenario Outline: The default operation of a resource
    Given a MET Norway Weather node with Resource "<resource>"
    When its Operation parameter is read
    Then its default is "<value>"

    Examples:
      | resource      | value        |
      | Weather Alert | getAll       |
      | Sun and Moon  | getSunEvents |

  # Criterion 2 (R-UI-01)
  Scenario Outline: The parameters shown for an operation
    Given a MET Norway Weather node with Resource "<resource>" and Operation "<operation>"
    When the parameters it shows are listed, leaving out Resource and Operation
    Then they are exactly <parameters>, in any order

    Examples:
      | resource      | operation       | parameters                                                                                                                       |
      | Weather Alert | Get Many        | Output, Include Geometry, Language, Event, Incident Name, Geographic Domain, County, Latitude, Longitude and Risk Matrix Colour |
      | Sun and Moon  | Get Sun Events  | Output, Latitude, Longitude, Date and Offset                                                                                     |
      | Sun and Moon  | Get Moon Events | Output, Latitude, Longitude, Date and Offset                                                                                     |

  # Criterion 3 (R-AL-01, R-SM-01)
  Scenario Outline: An operation under its new value
    Given a MET Norway Weather node with Resource "<resource>", Operation "<operation>", Output "Simplified" and <settings>
    And MET answers with <answer>
    When the node runs for one input item
    Then exactly one request is sent, with the path and query that <answer> was recorded for
    And the node outputs <count> items

    Examples:
      | resource      | operation       | settings                                                                  | answer                                            | count |
      | Weather Alert | Get Many        | Language "en" and Geographic Domain "marine"                              | test/fixtures/metalerts/ma-current-en-marine.json | 29    |
      | Sun and Moon  | Get Sun Events  | Latitude 60.3913, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00" | test/fixtures/sunrise/sr-sun-bergen-winter.json   | 4     |
      | Sun and Moon  | Get Moon Events | Latitude 60.3913, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00" | test/fixtures/sunrise/sr-moon-bergen-winter.json  | 4     |
