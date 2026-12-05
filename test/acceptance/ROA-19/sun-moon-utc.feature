Feature: Sun and moon times in UTC and the moon phase in both forms

  Each simplified Sun and Moon item keeps MET's time and adds timeUtc, the same instant in UTC
  with seconds. Moon items carry moonphase as a number of degrees, whether MET sends a bare
  number or an object with value. An item holding timeUtc marks it as derived in its source.

  # Criterion 1, R-SM-05
  Scenario: Sunrise in Bergen in winter
    Given the Sun and Moon resource with operation Get Sun Events and Output Simplified
    And MET answers with the recorded response test/fixtures/sunrise/sr-sun-bergen-winter.json (status 200)
    When the node runs for one input item
    Then the "sunrise" item holds time "2026-12-04T09:22+01:00" unchanged
    And it holds timeUtc "2026-12-04T08:22:00Z"

  # Criterion 2, R-SM-05
  Scenario Outline: Sun events in winter and summer
    Given the Sun and Moon resource with operation Get Sun Events and Output Simplified
    And MET answers with the recorded response test/fixtures/sunrise/<file> (status 200)
    When the node runs for one input item
    Then the "<event>" item holds time "<time>" and timeUtc "<timeUtc>"

    Examples:
      | file                      | event         | time                   | timeUtc              |
      | sr-sun-bergen-winter.json | sunset        | 2026-12-04T15:34+01:00 | 2026-12-04T14:34:00Z |
      | sr-sun-bergen-winter.json | solarnoon     | 2026-12-04T12:28+01:00 | 2026-12-04T11:28:00Z |
      | sr-sun-bergen-winter.json | solarmidnight | 2026-12-04T00:28+01:00 | 2026-12-03T23:28:00Z |
      | sr-sun-bergen-summer.json | sunrise       | 2026-06-21T04:09+02:00 | 2026-06-21T02:09:00Z |
      | sr-sun-bergen-summer.json | sunset        | 2026-06-21T23:11+02:00 | 2026-06-21T21:11:00Z |
      | sr-sun-bergen-summer.json | solarmidnight | 2026-06-21T01:40+02:00 | 2026-06-20T23:40:00Z |

  # Criterion 3, R-SM-05
  Scenario Outline: Sunrise time in another form
    Given the Sun and Moon resource with operation Get Sun Events and Output Simplified
    And MET answers with status 200, content type application/json and the body of test/fixtures/sunrise/sr-sun-bergen-winter.json with "properties.sunrise.time" set to "<time>"
    When the node runs for one input item
    Then the "sunrise" item holds time "<time>" and timeUtc "<timeUtc>"

    Examples:
      | time                      | timeUtc              |
      | 2026-12-04T05:35+00:00    | 2026-12-04T05:35:00Z |
      | 2026-12-04T22:15-10:00    | 2026-12-05T08:15:00Z |
      | 2026-12-04T06:05+05:45    | 2026-12-04T00:20:00Z |
      | 2026-12-04T09:22:30+01:00 | 2026-12-04T08:22:30Z |

  # Criterion 4, R-SM-06
  Scenario: Moon phase as MET sends it today
    Given the Sun and Moon resource with operation Get Moon Events and Output Simplified
    And MET answers with the recorded response test/fixtures/sunrise/sr-moon-bergen-winter.json (status 200)
    When the node runs for one input item
    Then each of the 4 items holds moonphase 302.98 as a number

  # Criterion 5, R-SM-06
  Scenario: Moon phase in the documented form
    Given the Sun and Moon resource with operation Get Moon Events and Output Simplified
    And MET answers with status 200, content type application/json and the body of test/fixtures/sunrise/sr-moon-bergen-winter.json with "properties.moonphase" replaced by {"value": 288.54}
    When the node runs for one input item
    Then each of the 4 items holds moonphase 288.54 as a number

  # Criterion 6, R-SM-05
  Scenario: Moon events in Bergen
    Given the Sun and Moon resource with operation Get Moon Events and Output Simplified
    And MET answers with the recorded response test/fixtures/sunrise/sr-moon-bergen-winter.json (status 200)
    When the node runs for one input item
    Then the items hold, in order:
      | event     | time                   | timeUtc              |
      | moonrise  | 2026-12-04T03:56+01:00 | 2026-12-04T02:56:00Z |
      | moonset   | 2026-12-04T13:26+01:00 | 2026-12-04T12:26:00Z |
      | high_moon | 2026-12-04T08:50+01:00 | 2026-12-04T07:50:00Z |
      | low_moon  | 2026-12-04T21:12+01:00 | 2026-12-04T20:12:00Z |

  # Criterion 7, R-OUT-06
  Scenario Outline: The source of a sun or moon item names the derived field
    Given the Sun and Moon resource with operation <operation> and Output Simplified
    And MET answers with the recorded response test/fixtures/sunrise/<file> (status 200)
    When the node runs for one input item
    Then each of the 4 items holds timeUtc
    And each item's source.derived is exactly ["timeUtc"]
    And each item's source.derivedNote is exactly "Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway."

    Examples:
      | operation       | file                       |
      | Get Sun Events  | sr-sun-bergen-winter.json  |
      | Get Moon Events | sr-moon-bergen-winter.json |
