Feature: Subseasonal Forecast Get gives one simplified item per day with 24-hour and 7-day values

  All scenarios use the MET Norway Weather node with Resource Subseasonal Forecast, Operation Get
  and a usable credential, for one input item. A recorded file is served with the status and
  headers of its .meta.json. Items are counted from 1 in output order.

  Background:
    Given a MET Norway Weather API credential whose Contact is usable

  # Criterion 1 (R-SS-01)
  Scenario Outline: Subseasonal Forecast Get sends one GET to the complete endpoint with lat, lon and altitude when given
    Given Subseasonal Forecast Get with Latitude 60.3913, Longitude 5.3221 and Altitude <altitude>
    When the node runs
    Then exactly one request is sent
    And it is a GET to https://api.met.no/weatherapi/subseasonal/1.0/complete
    And its query parameters are exactly <query>, in any order

    Examples:
      | altitude | query                                   |
      | 12       | lat=60.3913, lon=5.3221 and altitude=12 |
      | (empty)  | lat=60.3913 and lon=5.3221              |

  # Criterion 2 (R-SS-01)
  Scenario: The Bergen subseasonal forecast gives 26 daily items with 24-hour and 7-day values and their units
    Given Subseasonal Forecast Get with Latitude 60.3913, Longitude 5.3221, Altitude 12 and Output Simplified
    And MET answers with test/fixtures/subseasonal/ss-complete-bergen.json
    When the node runs
    Then the node outputs exactly 26 items
    And the time of item n equals properties.timeseries[n-1].time of the file for every n from 1 to 26
    And item 1 has time "2026-12-04T00:00:00Z" and item 26 has time "2026-12-29T00:00:00Z"
    And item 1 holds 19 values, 15 whose names start with next_24_hours_ and 4 whose names start with next_7_days_
    And item 1 holds these values and units entries:
      | field                                            | value | unit in units |
      | next_24_hours_air_temperature_max                | 8.2   | celsius       |
      | next_24_hours_air_temperature_max_percentile_10  | 6.6   | celsius       |
      | next_24_hours_precipitation_amount               | 0     | mm            |
      | next_24_hours_probability_of_precipitation       | 5.2   | %             |
      | next_24_hours_probability_of_heavy_precipitation | 0     | %             |
      | next_7_days_precipitation_amount                 | 39.2  | mm            |
      | next_7_days_precipitation_amount_percentile_90   | 69    | mm            |
      | next_7_days_probability_of_frost                 | 10    | %             |

  # Criterion 3 (R-SS-01)
  Scenario: Days without 7-day values in the Bergen subseasonal forecast give items with only 24-hour values
    Given Subseasonal Forecast Get with Latitude 60.3913, Longitude 5.3221, Altitude 12 and Output Simplified
    And MET answers with test/fixtures/subseasonal/ss-complete-bergen.json
    When the node runs
    Then items 1 to 20 each hold next_7_days_precipitation_amount
    And item 20 has time "2026-12-23T00:00:00Z"
    And item 21 has time "2026-12-24T00:00:00Z"
    And items 21 to 26 hold no field whose name starts with next_7_days_ and no units entry for one
    And item 26 holds next_24_hours_air_temperature_mean_percentile_10 -1.3 with unit "celsius"

  # Criterion 4 (R-ER-04)
  Scenario: A point outside the Nordic area fails with an API error naming the Subseasonal Forecast coverage
    Given Subseasonal Forecast Get with Latitude 35.6762, Longitude 139.6503 and Output Simplified
    And MET answers with test/fixtures/subseasonal/ss-complete-tokyo.txt
    When the node runs
    Then the item fails with an API error
    And the failure cause is configuration-invalid
    And the message is "The location is outside the area covered by Subseasonal Forecast"
    And the description names Norway, Sweden, Finland and Denmark as the coverage
