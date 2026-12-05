Feature: Nowcast Get gives one simplified item per five-minute step with the radar coverage

  All scenarios use the MET Norway Weather node with Resource Nowcast, Operation Get and a usable
  credential, for one input item. A recorded file is served with the status and headers of its
  .meta.json. Items are counted from 1 in output order.

  Background:
    Given a MET Norway Weather API credential whose Contact is usable

  # Criterion 1 (R-NC-01)
  Scenario Outline: Nowcast Get sends one GET to the complete endpoint with lat, lon and altitude when given
    Given Nowcast Get with Latitude 60.3913, Longitude 5.3221 and Altitude <altitude>
    When the node runs
    Then exactly one request is sent
    And it is a GET to https://api.met.no/weatherapi/nowcast/2.0/complete
    And its query parameters are exactly <query>, in any order

    Examples:
      | altitude | query                                  |
      | 4        | lat=60.3913, lon=5.3221 and altitude=4 |
      | (empty)  | lat=60.3913 and lon=5.3221             |

  # Criterion 2 (R-NC-01)
  Scenario: The Bergen nowcast gives 23 simplified items named and with units as Forecast items are
    Given Nowcast Get with Latitude 60.3913, Longitude 5.3221 and Output Simplified
    And MET answers with test/fixtures/nowcast/nc-complete-bergen.json
    When the node runs
    Then the node outputs exactly 23 items
    And item 1 has time "2026-12-03T21:15:00Z" and item 23 has time "2026-12-03T23:05:00Z"
    And item 1 holds these values and units entries:
      | field                             | value    | unit in units |
      | precipitation_rate                | 0        | mm/h          |
      | air_temperature                   | 8.4      | celsius       |
      | apparent_air_temperature          | 7.8      | celsius       |
      | relative_humidity                 | 99.3     | %             |
      | ultraviolet_index_clear_sky       | 0        | 1             |
      | wind_from_direction               | 157.6    | degrees       |
      | wind_speed                        | 1.5      | m/s           |
      | wind_speed_of_gust                | 2.4      | m/s           |
      | next_1_hours_symbol_code          | "cloudy" | none          |
      | next_1_hours_precipitation_amount | 0        | mm            |

  # Criterion 3 (R-NC-02)
  Scenario: Every item of the Bergen nowcast carries radar_coverage ok without a units entry
    Given Nowcast Get with Latitude 60.3913, Longitude 5.3221 and Output Simplified
    And MET answers with test/fixtures/nowcast/nc-complete-bergen.json
    When the node runs
    Then each of the 23 output items holds radar_coverage "ok"
    And no item's units holds an entry for radar_coverage

  # Criterion 4 (R-NC-03)
  Scenario: Steps holding only precipitation_rate give items with that value and the radar coverage
    Given Nowcast Get with Latitude 60.3913, Longitude 5.3221 and Output Simplified
    And MET answers with test/fixtures/nowcast/nc-complete-bergen.json
    When the node runs
    Then the node does not fail
    And item 2 has time "2026-12-03T21:20:00Z", precipitation_rate 0 and radar_coverage "ok"
    And item 2 holds no air_temperature, wind_speed or other value of item 1 apart from precipitation_rate
    And the units of item 2 is exactly {"precipitation_rate": "mm/h"}
    And items 3 to 23 likewise each hold precipitation_rate and radar_coverage "ok"

  # Criterion 5 (R-NC-02, R-NC-03)
  Scenario Outline: Steps without precipitation_rate give items when radar coverage is poor
    Given Nowcast Get with Latitude 60.3913, Longitude 5.3221 and Output Simplified
    And MET answers with the response described above with radar_coverage "<coverage>"
    When the node runs
    Then the node does not fail
    And it outputs exactly two items
    And item 1 has time "2026-12-03T21:15:00Z", air_temperature 8.4, radar_coverage "<coverage>" and units exactly {"air_temperature": "celsius"}
    And item 2 has time "2026-12-03T21:20:00Z", radar_coverage "<coverage>" and units exactly {}
    And neither item holds precipitation_rate, not even with the value null or 0

    Examples:
      | coverage                |
      | temporarily unavailable |
      | no coverage             |

  # Criterion 6 (R-ER-04)
  Scenario: A point outside the Nordic area fails with an API error naming the Nowcast coverage
    Given Nowcast Get with Latitude 35.6762, Longitude 139.6503 and Output Simplified
    And MET answers with test/fixtures/nowcast/nc-complete-tokyo.txt
    When the node runs
    Then the item fails with an API error
    And the failure cause is configuration-invalid
    And the message is "The location is outside the area covered by Nowcast"
    And the description names Norway, Sweden, Finland and Denmark as the coverage
