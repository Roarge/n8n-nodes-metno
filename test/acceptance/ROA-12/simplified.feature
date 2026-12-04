Feature: Simplified Forecast output with one item per time step

  With Output set to Simplified, Forecast Get gives one flat item per time step. Each value is
  named by its path inside the step, and its unit is carried in units. The source field of each
  item is covered by ROA-13 and is left out of every comparison here.

  Background:
    Given a MET Norway Weather API credential whose Contact is usable
    And Output set to Simplified

  # Criterion 1
  Scenario: The first compact step gives the worked item
    Given Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221 and Altitude 12
    And MET answers with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs for one input item
    Then the first output item, with source left out, deep-equals the worked item in section 7 of docs/specification.md with source left out
    And so it holds time "2026-12-03T21:00:00Z", latitude 60.3913, longitude 5.3221, altitude 12 and updated_at "2026-12-03T20:29:35Z"
    And it holds next_1_hours_precipitation_amount 0 with units.next_1_hours_precipitation_amount "mm"
    And units holds no entry for next_1_hours_symbol_code, next_6_hours_symbol_code or next_12_hours_symbol_code

  # Criterion 2
  Scenario: One item per time step in the order MET sends them
    Given Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221 and Altitude 12
    And MET answers with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs for one input item
    Then the node outputs exactly 83 items
    And the time of item n equals properties.timeseries[n-1].time of the file for every n from 1 to 83
    And item 1 has time "2026-12-03T21:00:00Z" and item 83 has time "2026-12-13T18:00:00Z"
    And every item has latitude 60.3913, longitude 5.3221, altitude 12 and updated_at "2026-12-03T20:29:35Z"

  # Criterion 3
  Scenario: The last step holds instant values only
    Given Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221 and Altitude 12
    And MET answers with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs for one input item
    Then item 83 holds, besides source, exactly time, latitude, longitude, altitude, updated_at, units and these values:
      | air_pressure_at_sea_level | 1017.4 |
      | air_temperature           | 7.7    |
      | cloud_area_fraction       | 100    |
      | relative_humidity         | 94     |
      | wind_from_direction       | 157.9  |
      | wind_speed                | 4.5    |
    And it holds no field whose name starts with next_
    And its units holds exactly the six entries for these values

  # Criterion 4
  Scenario: A short-range step without six- or twelve-hour periods
    Given Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221 and Altitude 12
    And MET answers with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs for one input item
    Then item 47 has time "2026-12-05T19:00:00Z"
    And it holds next_1_hours_symbol_code "cloudy" and next_1_hours_precipitation_amount 0
    And it holds no field whose name starts with next_6_hours or next_12_hours

  # Criterion 5
  Scenario: An empty twelve-hour details object gives only the symbol code
    Given Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221 and Altitude 12
    And MET answers with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs for one input item
    Then item 52 has time "2026-12-06T00:00:00Z"
    And it holds next_12_hours_symbol_code "partlycloudy_day" and no other field whose name starts with next_12_hours
    And it holds next_6_hours_symbol_code "fair_night" and next_6_hours_precipitation_amount 0
    And it holds no field whose name starts with next_1_hours

  # Criterion 6
  Scenario: Complete fields the data model omits are kept
    Given Forecast Get with Detail Complete, Latitude 60.3913, Longitude 5.3221 and Altitude 12
    And MET answers with test/fixtures/locationforecast/lf-complete-bergen.json
    When the node runs for one input item
    Then the node outputs exactly 84 items
    And item 1 has time "2026-12-03T20:00:00Z" and holds 34 value fields besides time, latitude, longitude, altitude, updated_at, units and source
    And item 1 holds these fields and units entries:
      | field                                      | value       | unit in units |
      | apparent_air_temperature                   | 7.5         | celsius       |
      | air_temperature_percentile_10              | 7.5         | celsius       |
      | wind_speed_of_gust                         | 3           | m/s           |
      | ultraviolet_index_clear_sky                | 0           | 1             |
      | next_12_hours_symbol_confidence            | "uncertain" | none          |
      | next_12_hours_probability_of_precipitation | 34.2        | %             |
      | next_1_hours_probability_of_thunder        | 0.9         | %             |
      | next_6_hours_air_temperature_max           | 8.5         | celsius       |
      | next_6_hours_precipitation_amount_max      | 1.3         | mm            |

  # Criterion 7
  Scenario: Variables MET does not send are absent
    Given Forecast Get with Detail Complete, Latitude 35.6762 and Longitude 139.6503
    And MET answers with test/fixtures/locationforecast/lf-complete-tokyo.json
    When the node runs for one input item
    Then the node outputs exactly 90 items
    And item 1 has time "2026-12-03T21:00:00Z" and altitude 49
    And no item holds a field named wind_speed_of_gust, air_temperature_percentile_10, air_temperature_percentile_90, wind_speed_percentile_10, wind_speed_percentile_90, next_1_hours_probability_of_precipitation, next_1_hours_precipitation_amount_max or next_12_hours_symbol_confidence, not even with the value null or 0
    And no item's units holds an entry for any of those names

  # Criterion 8
  # The response is the one the issue describes for this criterion. The step definition holds it,
  # chosen by the name of this scenario.
  Scenario: Misspelled symbol codes pass through, and a value without a unit gets no units entry
    Given Forecast Get with Detail Compact, Latitude 59.9139, Longitude 10.7522 and Altitude 10
    And MET answers with the response described above
    When the node runs for one input item
    Then the node outputs exactly one item
    And it holds next_1_hours_symbol_code "lightssleetshowersandthunder"
    And it holds next_6_hours_symbol_code "lightssnowshowersandthunder"
    And it holds air_temperature -0.5
    And its units is exactly {"next_1_hours_precipitation_amount": "mm", "next_6_hours_precipitation_amount": "mm"}

  # Criterion 9
  # The response is the one the issue describes for this criterion. The step definition holds it,
  # chosen by the name of this scenario.
  Scenario: Arrays are kept unchanged
    Given Forecast Get with Detail Compact, Latitude 59.9139, Longitude 10.7522 and Altitude 10
    And MET answers with the response described above
    When the node runs for one input item
    Then the node outputs exactly one item
    And it holds levels equal to the array [1, 2, 3]
    And it holds no field named levels_0, levels_1 or levels_2
    And its units is exactly {}
