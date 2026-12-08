Feature: Parameter descriptions that say what the node does

  # Criterion 1
  Scenario: The Output description of the MET Norway Weather node
    Given the MET Norway Weather node
    When the description of its Output parameter is read
    Then no sentence of it contains both "Subseasonal" and "coming from"
    And it says that the wind direction of Forecast and Nowcast is the direction the wind is coming from
    And it contains "e.g.", "coming from", "radar" and "moving towards"

  # Criterion 2
  Scenario Outline: The Risk Matrix Colour description
    Given <node>
    When the description of its Risk Matrix Colour parameter is read
    Then it does not contain "Leave empty"
    And it contains "Any"
    And the parameter still offers the options Any, Yellow, Orange and Red, with Any as the default and the values they have now

    Examples:
      | node                                                                             |
      | a MET Norway Weather node with Resource "Weather Alert" and Operation "Get Many" |
      | a MET Norway Weather Alert Trigger                                               |

  # Criterion 2: on the MET Norway Weather node the description also contains e.g.
  Scenario: The Risk Matrix Colour description of the MET Norway Weather node gives an example
    Given a MET Norway Weather node with Resource "Weather Alert" and Operation "Get Many"
    When the description of its Risk Matrix Colour parameter is read
    Then it does not contain "Leave empty"
    And it contains "e.g."

  # Criterion 3
  Scenario Outline: The Offset description
    Given a MET Norway Weather node with Resource "Sun and Moon" and Operation "<operation>"
    When the description of its Offset parameter is read
    Then it contains "+HH:MM" and "-HH:MM"
    And it does not contain "hh:mm"
    And it contains "e.g."

    Examples:
      | operation       |
      | Get Sun Events  |
      | Get Moon Events |
