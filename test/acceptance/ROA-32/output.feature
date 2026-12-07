Feature: Output choices and Continue On Fail across every operation

  Every scenario uses a usable credential, and Continue On Fail is off unless a scenario sets it.
  MET answers with a recorded response means the body of that file served with the status and
  headers given in its .meta.json. Paired with input item n means that the output item's paired
  item points to input index n, counting from 0. Where Output is Selected Fields and a scenario
  names no Fields, Fields is the one the issue gives for it: air_temperature for Forecast, area for
  Weather Alert and sea_water_temperature for Ocean Forecast.

  # Criterion 1 (R-OUT-01)
  Scenario Outline: Output with Simplified as default
    Given a MET Norway Weather node with Resource "<resource>" and Operation "<operation>"
    When its parameters are read
    Then it shows a parameter "Output" with exactly the options "Simplified", "Raw" and "Selected Fields"
    And "Simplified" is the default

    Examples:
      | resource             | operation        |
      | Forecast             | Get              |
      | Nowcast              | Get              |
      | Weather Alert        | Get Many         |
      | Sun and Moon         | Get Sun Events   |
      | Sun and Moon         | Get Moon Events  |
      | Ocean Forecast       | Get              |
      | Tide                 | Get              |
      | Air Quality          | Get              |
      | Subseasonal Forecast | Get              |

  # Criterion 2 (R-OUT-03)
  Scenario: Forecast with two fields, one missing from the last step
    Given a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude 60.3913, Longitude 5.3221, Altitude 12, Detail "Compact"
    And Output "Selected Fields" with Fields "air_temperature" and "next_1_hours_precipitation_amount"
    When the node runs and MET answers with the recorded response lf-compact-bergen
    Then the node outputs 83 items, one per time step in the file
    And the first item has exactly the keys "air_temperature", "next_1_hours_precipitation_amount" and "source", with air_temperature 8.4 and next_1_hours_precipitation_amount 0
    And the last item has exactly the keys "air_temperature" and "source", with air_temperature 7.7

  # Criterion 2 (R-OUT-03)
  Scenario: Sun events keep null values that Simplified keeps
    Given a MET Norway Weather node with Resource "Sun and Moon", Operation "Get Sun Events", Latitude 78.2232, Longitude 15.6267, Date "2026-12-04" and no Offset
    And Output "Selected Fields" with Fields "event" and "time"
    When the node runs and MET answers with the recorded response sr-sun-longyearbyen-winter
    Then the node outputs 4 items, each with exactly the keys "event", "time" and "source"
    And the items have, in order, event "sunrise" with time null, event "sunset" with time null, event "solarnoon" with time "2026-12-04T10:47+00:00", and event "solarmidnight" with time "2026-12-03T22:47+00:00"

  # Criterion 2 (R-OUT-03)
  Scenario: Weather alerts with a field the node adds
    Given a MET Norway Weather node with Resource "Weather Alert", Operation "Get Many", Language "en" and Geographic Domain "marine"
    And Output "Selected Fields" with Fields "area" and "intervalStart"
    When the node runs and MET answers with the recorded response ma-current-en-marine
    Then the node outputs 29 items, one per feature in the file
    And the first item has exactly the keys "area", "intervalStart" and "source", with area "Froeya - Roervik" and intervalStart "2026-12-02T17:00:00+00:00"

  # Criterion 3 (R-OUT-10). For Selected Fields, Fields is air_temperature.
  Scenario Outline: 204 and empty bodies
    Given a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude 60.3913, Longitude 5.3221, Altitude 12, Detail "Compact" and Output "<output>"
    When the node runs and MET answers <response>
    Then the node outputs no items
    And the execution does not fail

    Examples:
      | output          | response                                                                        |
      | Simplified      | status 204 with no body                                                         |
      | Raw             | status 204 with no body                                                         |
      | Selected Fields | status 204 with no body                                                         |
      | Simplified      | status 200, Content-Type "application/json", Content-Length 0 and an empty body |
      | Raw             | status 200, Content-Type "application/json", Content-Length 0 and an empty body |
      | Selected Fields | status 200, Content-Type "application/json", Content-Length 0 and an empty body |

  # Criterion 4 (R-OUT-10). For Selected Fields, Fields is area.
  Scenario Outline: An alert list with no features
    Given a MET Norway Weather node with Resource "Weather Alert", Operation "Get Many", Language "en", Latitude 60.3913, Longitude 5.3221 and Output "<output>"
    When the node runs and MET answers with the recorded response ma-current-en-bergen, whose features list is empty
    Then the node outputs <count>

    Examples:
      | output          | count                                                                                                                        |
      | Simplified      | no items                                                                                                                     |
      | Selected Fields | no items                                                                                                                     |
      | Raw             | one item whose data is {"features":[],"lang":"en","lastChange":"2026-12-03T21:19:53+00:00","type":"FeatureCollection"} and which has a source |

  # Criterion 4 (R-OUT-10)
  Scenario Outline: A forecast with no time steps
    Given a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude 60.3913, Longitude 5.3221, Altitude 12, Detail "Compact" and Output "<output>"
    When the node runs and MET answers 200 with the recorded headers of lf-compact-bergen and the body of lf-compact-bergen.json with properties.timeseries replaced by an empty list
    Then the node outputs <count>

    Examples:
      | output     | count                                            |
      | Simplified | no items                                         |
      | Raw        | one item whose data is that body, unchanged      |

  # Criterion 5 (R-OUT-10, R-OC-02). For Selected Fields, Fields is sea_water_temperature.
  Scenario Outline: The land answer fails instead of giving nothing
    Given a MET Norway Weather node with Resource "Ocean Forecast", Operation "Get", Latitude 61.5, Longitude 9.5 and Output "<output>"
    When the node runs and MET answers with the recorded response of-complete-inland
    Then <result>

    Examples:
      | output          | result                                                                                     |
      | Simplified      | the item fails with an input error, failure cause "configuration-invalid" and message "There is no ocean forecast for this location" |
      | Selected Fields | the item fails with an input error, failure cause "configuration-invalid" and message "There is no ocean forecast for this location" |
      | Raw             | the node outputs one item whose data has the same content as of-complete-inland.json      |

  # Criterion 6 (R-OUT-12)
  Scenario Outline: Several inputs, several items each
    Given a MET Norway Weather node with Resource "Sun and Moon", Operation "Get Sun Events" and Output "<output>"
    When the node runs with two input items:
      | latitude | longitude | date       | offset |
      | 60.3913  | 5.3221    | 2026-12-04 | +01:00 |
      | 78.2232  | 15.6267   | 2026-12-04 |        |
    And MET answers the first with the recorded response sr-sun-bergen-winter and the second with the recorded response sr-sun-longyearbyen-winter
    Then the node outputs <items>

    Examples:
      | output     | items                                                                                   |
      | Simplified | 8 items, the first four paired with input item 0 and the last four with input item 1    |
      | Raw        | 2 items, the first paired with input item 0 and the second with input item 1            |

  # Criterion 7 (R-ER-11, R-OUT-12). Air Quality uses Location Type Coordinates in both rows.
  Scenario Outline: A failing first item does not stop the second
    Given a MET Norway Weather node with Resource "<resource>", Operation "<operation>", Output "Simplified" and Continue On Fail set
    When the node runs with two input items, the first with <failing input> and the second with <good input>
    And MET answers the first request with <failing answer> and the second with the recorded response <good answer>
    Then the first output item is exactly {"error": "<message>"} and is paired with input item 0
    And the remaining output items are the simplified items of <good answer>, each paired with input item 1

    Examples:
      | resource             | operation       | failing input                                    | failing answer                                                   | message                                                       | good input                                         | good answer          |
      | Forecast             | Get             | Latitude 35.6762, Longitude 139.6503              | status 404, Content-Type "text/plain;charset=UTF-8", body "404" | MET Norway has no data for this request                       | Latitude 60.3913, Longitude 5.3221, Altitude 12    | lf-compact-bergen    |
      | Nowcast              | Get             | Latitude 35.6762, Longitude 139.6503              | the recorded response nc-complete-tokyo                          | The location is outside the area covered by Nowcast           | Latitude 60.3913, Longitude 5.3221                 | nc-complete-bergen   |
      | Subseasonal Forecast | Get             | Latitude 35.6762, Longitude 139.6503              | the recorded response ss-complete-tokyo                          | The location is outside the area covered by Subseasonal Forecast | Latitude 60.3913, Longitude 5.3221, Altitude 12 | ss-complete-bergen   |
      | Ocean Forecast       | Get             | Latitude 1, Longitude 1                           | the recorded response of-complete-outside                        | The location is outside the area covered by Ocean Forecast    | Latitude 60.4, Longitude 4.5                       | of-complete-sea      |
      | Air Quality          | Get             | Latitude 35.6762, Longitude 139.6503              | the recorded response aq-point-tokyo                             | The location is outside the area covered by Air Quality       | Latitude 60.3913, Longitude 5.3221                 | aq-point-bergen      |
      | Tide                 | Get             | Harbour "narnia"                                  | the recorded response tw-harbor-invalid                          | MET Norway did not accept the request parameters              | Harbour "oslo"                                     | tw-harbor-oslo       |
      | Weather Alert        | Get Many        | Language "en", County "46"                   | status 503, Content-Type "text/plain;charset=UTF-8", body "503" | MET Norway is temporarily unavailable                         | Language "en", Geographic Domain "marine"     | ma-current-en-marine |
      | Sun and Moon         | Get Sun Events  | Latitude 60.3913, Longitude 5.3221, Date "2026-12-05", Offset "+01:00" | status 500, Content-Type "text/plain;charset=UTF-8", body "500" | MET Norway answered with status 500 | Latitude 60.3913, Longitude 5.3221, Date "2026-12-04", Offset "+01:00" | sr-sun-bergen-winter |
      | Sun and Moon         | Get Moon Events | Latitude 60.3913, Longitude 5.3221, Date "2026-12-05", Offset "+01:00" | status 500, Content-Type "text/plain;charset=UTF-8", body "500" | MET Norway answered with status 500 | Latitude 60.3913, Longitude 5.3221, Date "2026-12-04", Offset "+01:00" | sr-moon-bergen-winter |

  # Criterion 8 (R-SM-03)
  Scenario Outline: Four events in a fixed order
    Given a MET Norway Weather node with Resource "Sun and Moon", Operation "<operation>", Latitude 60.3913, Longitude 5.3221, Date "2026-12-04" and Offset "+01:00"
    And Output "Selected Fields" with Fields "body" and "event"
    When the node runs and MET answers with the recorded response <recording>
    Then the node outputs exactly 4 items, each with exactly the keys "body", "event" and "source"
    And the items have, in order, body "<body>" and event <events>

    Examples:
      | operation       | recording             | body | events                                                 |
      | Get Sun Events  | sr-sun-bergen-winter  | Sun  | "sunrise", "sunset", "solarnoon" and "solarmidnight"   |
      | Get Moon Events | sr-moon-bergen-winter | Moon | "moonrise", "moonset", "high_moon" and "low_moon"      |
