Feature: Sun and Moon operations with four event items per request

  Get Sun Events and Get Moon Events ask MET for a location, an optional Date and an optional
  Offset. In Simplified output each request gives four items, one per event, in a fixed order,
  and an event MET sends with null values or leaves out still gives its item with null fields.

  # Criterion 1, R-SM-01
  Scenario Outline: Request for sun or moon events with Date and Offset
    Given the Sun and Moon resource with operation <operation>
    And Latitude 60.3913, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00"
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/sunrise/3.0/<path>"
    And the query holds exactly lat=60.3913, lon=5.3221, date=2026-12-04 and offset=%2B01:00

    Examples:
      | operation       | path |
      | Get Sun Events  | sun  |
      | Get Moon Events | moon |

  # Criterion 2, R-SM-01
  Scenario: Moon request without Offset
    Given the Sun and Moon resource with operation Get Moon Events
    And Latitude 78.2232, Longitude 15.6267, Date "2026-12-04" and Offset empty
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/sunrise/3.0/moon"
    And the query holds exactly lat=78.2232, lon=15.6267 and date=2026-12-04

  # Criterion 2, R-SM-01
  Scenario: Sun request without Date and Offset
    Given the Sun and Moon resource with operation Get Sun Events
    And Latitude 60.3913, Longitude 5.3221, Date empty and Offset empty
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/sunrise/3.0/sun"
    And the query holds exactly lat=60.3913 and lon=5.3221

  # Criterion 3, R-SM-01
  Scenario Outline: Date refused
    Given the Sun and Moon resource with operation Get Sun Events
    And Latitude 60.3913, Longitude 5.3221 and Date "<date>"
    When the node runs for one input item
    Then no request is sent
    And the item fails with an input error

    Examples:
      | date             | why                         |
      | 2026-12-4        | day not two digits          |
      | 04.12.2026       | wrong order and separator   |
      | 2026-12-04T00:00 | a time is attached          |
      | 2026-02-30       | not a date in the calendar  |

  # Criterion 4, R-SM-03
  Scenario: Simplified sun events for Bergen in winter
    Given the Sun and Moon resource with operation Get Sun Events and Output Simplified
    And MET answers with the recorded response test/fixtures/sunrise/sr-sun-bergen-winter.json (status 200)
    When the node runs for one input item
    Then it outputs 4 items
    And every item holds body "Sun", latitude 60.3913, longitude 5.3221, intervalStart "2026-12-03T23:28:00Z" and intervalEnd "2026-12-04T23:38:00Z"
    And the items hold, in this order:
      | event         | time                   | azimuth | disc_centre_elevation | visible |
      | sunrise       | 2026-12-04T09:22+01:00 | 137.83  |                       |         |
      | sunset        | 2026-12-04T15:34+01:00 | 222.09  |                       |         |
      | solarnoon     | 2026-12-04T12:28+01:00 |         | 7.34                  | true    |
      | solarmidnight | 2026-12-04T00:28+01:00 |         | -51.81                | false   |
    And a blank cell means the item has no field of that name

  # Criterion 5, R-SM-03
  Scenario: Simplified moon events for Bergen in winter
    Given the Sun and Moon resource with operation Get Moon Events and Output Simplified
    And MET answers with the recorded response test/fixtures/sunrise/sr-moon-bergen-winter.json (status 200)
    When the node runs for one input item
    Then it outputs 4 items
    And every item holds body "Moon", latitude 60.3913, longitude 5.3221, intervalStart "2026-12-03T23:38:00Z" and intervalEnd "2026-12-04T23:38:00Z"
    And the items hold, in this order:
      | event     | time                   | azimuth | disc_centre_elevation | visible |
      | moonrise  | 2026-12-04T03:56+01:00 | 111.21  |                       |         |
      | moonset   | 2026-12-04T13:26+01:00 | 244.15  |                       |         |
      | high_moon | 2026-12-04T08:50+01:00 |         | 17.39                 | true    |
      | low_moon  | 2026-12-04T21:12+01:00 |         | -44.31                | false   |
    And a blank cell means the item has no field of that name

  # Criterion 6, R-SM-03
  Scenario: Moon events arrive in another order
    Given the Sun and Moon resource with operation Get Moon Events and Output Simplified
    And MET answers with status 200, content type application/json and the body of test/fixtures/sunrise/sr-moon-bergen-winter.json with the keys of "properties" rewritten in the order body, low_moon, high_moon, moonset, moonrise, moonphase and the values unchanged
    When the node runs for one input item
    Then it outputs 4 items whose event values are, in order, "moonrise", "moonset", "high_moon" and "low_moon"

  # Criterion 7, R-SM-04
  Scenario: Sun events in Longyearbyen in December
    Given the Sun and Moon resource with operation Get Sun Events and Output Simplified
    And MET answers with the recorded response test/fixtures/sunrise/sr-sun-longyearbyen-winter.json (status 200)
    When the node runs for one input item
    Then it outputs 4 items
    And every item holds body "Sun", latitude 78.2232 and longitude 15.6267
    And the items hold, in this order:
      | event         | time                   | timeUtc | azimuth | disc_centre_elevation | visible |
      | sunrise       | null                   | null    | null    |                       |         |
      | sunset        | null                   | null    | null    |                       |         |
      | solarnoon     | 2026-12-04T10:47+00:00 |         |         | -10.49                | false   |
      | solarmidnight | 2026-12-03T22:47+00:00 |         |         | -33.98                | false   |
    And "null" means the field is present with the value null
    And a blank cell is not checked by this scenario

  # Criterion 8, R-SM-04
  Scenario: Sunset and solar noon are missing from the response
    Given the Sun and Moon resource with operation Get Sun Events and Output Simplified
    And MET answers with status 200, content type application/json and the body of test/fixtures/sunrise/sr-sun-bergen-winter.json with the "sunset" and "solarnoon" keys removed from "properties"
    When the node runs for one input item
    Then it outputs 4 items whose event values are, in order, "sunrise", "sunset", "solarnoon" and "solarmidnight"
    And the "sunset" item holds body "Sun", latitude 60.3913, longitude 5.3221, intervalStart "2026-12-03T23:28:00Z", intervalEnd "2026-12-04T23:38:00Z", and time, timeUtc and azimuth each present with the value null
    And the "solarnoon" item holds time, timeUtc, disc_centre_elevation and visible each present with the value null
    And the "sunrise" item holds time "2026-12-04T09:22+01:00" and azimuth 137.83

  # Criterion 9, R-SM-04
  Scenario: Moonrise is missing and low moon has null values
    Given the Sun and Moon resource with operation Get Moon Events and Output Simplified
    And MET answers with status 200, content type application/json and the body of test/fixtures/sunrise/sr-moon-longyearbyen-winter.json with the "moonrise" key removed from "properties" and "low_moon" replaced by {"time": null, "disc_centre_elevation": null, "visible": null}
    When the node runs for one input item
    Then it outputs 4 items whose event values are, in order, "moonrise", "moonset", "high_moon" and "low_moon"
    And the "moonrise" item holds body "Moon", latitude 78.2232, longitude 15.6267, and time, timeUtc and azimuth each present with the value null
    And the "low_moon" item holds time, timeUtc, disc_centre_elevation and visible each present with the value null
    And the "moonset" item holds time "2026-12-04T08:02+00:00" and azimuth 193.03
