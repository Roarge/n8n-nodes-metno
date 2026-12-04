Feature: Sun and moon time zone offset

  Get Sun Events and Get Moon Events take an Offset. MET does not check it,
  so the node accepts only +HH:MM or -HH:MM from -12:00 to +15:00, refuses
  -00:00 and anything else before any request, and sends + as %2B.

  Scenario Outline: An offset at or east of GMT is accepted and its sign encoded
    Given Offset is "<offset>"
    When the node prepares the Offset for a request
    Then Offset is accepted
    And the query carries "offset=<sent>"

    Examples:
      | offset  | sent       |
      | +01:00  | %2B01:00   |
      | +02:00  | %2B02:00   |
      | +00:00  | %2B00:00   |
      | +05:30  | %2B05:30   |
      | +15:00  | %2B15:00   |

  Scenario Outline: An offset west of GMT is accepted unchanged
    Given Offset is "<offset>"
    When the node prepares the Offset for a request
    Then Offset is accepted
    And the query carries "offset=<offset>"

    Examples:
      | offset  |
      | -05:00  |
      | -09:30  |
      | -12:00  |

  Scenario Outline: An offset beyond the range is refused although MET would answer it
    Given Offset is "<offset>"
    When the node prepares the Offset for a request
    Then Offset is refused with an input error
    And no offset is produced for a request

    Examples:
      | offset  |
      | +15:01  |
      | +15:30  |
      | +25:00  |
      | -12:01  |
      | -13:00  |

  Scenario: GMT must be written with a plus sign
    Given Offset is "-00:00"
    When the node prepares the Offset for a request
    Then Offset is refused with an input error
    And no offset is produced for a request

  Scenario Outline: Only a sign, two hour digits, a colon and two minute digits are accepted
    Given Offset is "<offset>"
    When the node prepares the Offset for a request
    Then Offset is refused with an input error
    And no offset is produced for a request

    Examples:
      | offset     |
      | 01:00      |
      | +1:00      |
      | +01:5      |
      | +0100      |
      | +01        |
      | +01:60     |
      | +01:00:00  |
      | UTC+1      |
      | Z          |
