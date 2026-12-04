Feature: Latitude and longitude are rounded to four decimals and bad values are refused

  # Criterion 1, R-CO-01
  Scenario Outline: A coordinate with a half in the fifth decimal rounds away from zero
    Given Latitude is <input>
    When the node prepares the coordinates for a request
    Then Latitude is accepted
    And the latitude sent is "<sent>"

    Examples:
      | input     | sent     |
      | 59.91395  | 59.914   |
      | -0.12785  | -0.1279  |
      | 1.00005   | 1.0001   |
      | 0.00005   | 0.0001   |
      | -0.00005  | -0.0001  |

  # Criterion 2, R-CO-01
  Scenario Outline: A coordinate is rounded to the nearest fourth decimal, not cut
    Given Longitude is <input>
    When the node prepares the coordinates for a request
    Then Longitude is accepted
    And the longitude sent is "<sent>"

    Examples:
      | input      | sent      |
      | 10.75229   | 10.7523   |
      | -10.75229  | -10.7523  |
      | 59.913949  | 59.9139   |
      | 5.3221     | 5.3221    |

  # Criterion 3, R-CO-02
  Scenario Outline: Trailing zeros, exponent notation and minus zero never reach MET
    Given Latitude is the number <input>
    When the node prepares the coordinates for a request
    Then the latitude sent is "<sent>"

    Examples:
      | input       | sent  |
      | 60.10004    | 60.1  |
      | 60          | 60    |
      | -0.00004    | 0     |
      | -0          | 0     |
      | 0.0000004   | 0     |

  # Criterion 3, R-CO-02
  Scenario: The recorded sea point keeps its short form
    Given Latitude is 60.4 and Longitude is 4.5
    When the node prepares the coordinates for a request
    Then the latitude sent is "60.4" and the longitude sent is "4.5"
    And these match the query "lat=60.4&lon=4.5" of test/fixtures/oceanforecast/of-complete-sea.meta.json

  # Criterion 4, R-CO-03
  Scenario Outline: Latitude must lie from -90 to 90 once rounded
    Given Latitude is <input> and Longitude is 5.3221
    When the node prepares the coordinates for a request
    Then the outcome is <outcome>

    Examples:
      | input      | outcome                                                       |
      | 90.00004   | accepted, latitude sent "90"                                  |
      | -90.00004  | accepted, latitude sent "-90"                                 |
      | 90.00005   | refused with an input error whose message contains "Latitude" |
      | -90.00005  | refused with an input error whose message contains "Latitude" |
      | 91         | refused with an input error whose message contains "Latitude" |

  # Criterion 5, R-CO-03
  Scenario Outline: Longitude must lie from -180 to 180 once rounded
    Given Latitude is 60.3913 and Longitude is <input>
    When the node prepares the coordinates for a request
    Then the outcome is <outcome>

    Examples:
      | input       | outcome                                                        |
      | 180.00004   | accepted, longitude sent "180"                                 |
      | -180        | accepted, longitude sent "-180"                                |
      | 180.00005   | refused with an input error whose message contains "Longitude" |
      | -181        | refused with an input error whose message contains "Longitude" |

  # Criterion 6, R-CO-03
  Scenario Outline: Latitude given as text must be a finite number with a dot
    Given Latitude is the text "<text>" and Longitude is 5.3221
    When the node prepares the coordinates for a request
    Then Latitude is refused with an input error whose message contains "Latitude"
    And no coordinate text is produced for a request

    Examples:
      | text      |
      | 59,9139   |
      | sixty     |
      | Infinity  |
      | NaN       |

  # Criterion 6, R-CO-03
  Scenario: Latitude given as dot-decimal text is accepted
    Given Latitude is the text "59.9139" and Longitude is 10.7522
    When the node prepares the coordinates for a request
    Then the latitude sent is "59.9139" and the longitude sent is "10.7522"
