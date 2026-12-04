Feature: Altitude is rounded to whole metres and values out of range are refused

  # Criterion 1, R-CO-04
  Scenario Outline: An altitude in whole metres inside the range is accepted unchanged
    Given Altitude is <input>
    When the node prepares the altitude for a request
    Then Altitude is accepted
    And the altitude sent is "<sent>"

    Examples:
      | input | sent  |
      | 12    | 12    |
      | 0     | 0     |
      | -500  | -500  |
      | 9000  | 9000  |

  # Criterion 2, R-CO-04
  Scenario Outline: An altitude with a fraction is rounded to the nearest whole metre, a half away from zero
    Given Altitude is <input>
    When the node prepares the altitude for a request
    Then Altitude is accepted
    And the altitude sent is "<sent>"

    Examples:
      | input    | sent  |
      | 12.4     | 12    |
      | 12.6     | 13    |
      | 12.5     | 13    |
      | -3.7     | -4    |
      | -3.5     | -4    |
      | 8999.6   | 9000  |
      | -499.6   | -500  |
      | 9000.4   | 9000  |
      | -500.4   | -500  |

  # Criterion 3, R-CO-04
  Scenario Outline: An altitude outside the range once rounded is refused before any request
    Given Altitude is <input>
    When the node prepares the altitude for a request
    Then Altitude is refused with an input error
    And no altitude text is produced for a request

    Examples:
      | input  |
      | -501   |
      | 9001   |
      | 12000  |
      | -1000  |
      | 9000.5 |
      | -500.5 |

  # Criterion 4, R-CO-04
  Scenario: No Altitude means nothing to round and nothing to refuse
    Given Altitude is not set
    When the node prepares the altitude for a request
    Then nothing is refused
    And no altitude is produced for the request

  # Criterion 5, R-CO-04
  Scenario: An altitude written with a decimal comma is refused before any request
    Given Altitude is the text "12,5"
    When the node prepares the altitude for a request
    Then Altitude is refused with an input error
    And no altitude text is produced for a request
