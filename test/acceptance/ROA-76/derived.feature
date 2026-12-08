Feature: Selected Fields items name only the derived fields they hold

  All scenarios use a usable credential, one input item and Output Selected Fields. MET answers
  with its recording means the body of the file named below served with the status and headers
  given in its .meta.json.

  Sun is Resource Sun and Moon with Operation Get Sun Events, Latitude 60.3913, Longitude 5.3221,
  Date 2026-12-04 and Offset +01:00, and its recording is test/fixtures/sunrise/sr-sun-bergen-winter.json.
  Moon is Resource Sun and Moon with Operation Get Moon Events and the same Latitude, Longitude,
  Date and Offset, and its recording is test/fixtures/sunrise/sr-moon-bergen-winter.json.
  Ocean is Resource Ocean Forecast with Operation Get, Latitude 60.4 and Longitude 4.5, and its
  recording is test/fixtures/oceanforecast/of-complete-sea.json.

  The note is the text: Values in the derived fields are computed by n8n-nodes-metno and are not
  the responsibility of MET Norway.

  # Criterion 1 (R-OUT-03, R-OUT-06)
  # The sun items have, in order, event sunrise, sunset, solarnoon and solarmidnight, with time
  # 2026-12-04T09:22+01:00, 2026-12-04T15:34+01:00, 2026-12-04T12:28+01:00 and
  # 2026-12-04T00:28+01:00. The moon items have, in order, event moonrise, moonset, high_moon and
  # low_moon, with time 2026-12-04T03:56+01:00, 2026-12-04T13:26+01:00, 2026-12-04T08:50+01:00 and
  # 2026-12-04T21:12+01:00. The first ocean item has sea_water_temperature 9.4 and the last 9.6.
  Scenario Outline: Fields that leave out the derived field
    Given <operation> with Fields <fields>
    And MET answers with its recording
    When the node runs
    Then the node outputs <count> items, each with exactly the keys <keys>
    And the source of every item holds exactly fetchedAt, revalidatedAt, expires, lastModified, fromStore, product, attribution and licenceUrl

    Examples:
      | operation | fields                  | count | keys                                 |
      | Sun       | "event" and "time"      | 4     | "event", "time" and "source"         |
      | Moon      | "event" and "time"      | 4     | "event", "time" and "source"         |
      | Ocean     | "sea_water_temperature" | 195   | "sea_water_temperature" and "source" |

  # Criterion 2 (R-OUT-06)
  # The first sun item has timeUtc 2026-12-04T08:22:00Z and the first moon item
  # 2026-12-04T02:56:00Z. Every ocean item has snapped true.
  Scenario Outline: Fields that keep the derived field
    Given <operation> with Fields <fields>
    And MET answers with its recording
    When the node runs
    Then the node outputs <count> items, each with exactly the keys <keys>
    And the source of every item holds exactly fetchedAt, revalidatedAt, expires, lastModified, fromStore, product, attribution, licenceUrl, derived and derivedNote
    And its derived is exactly [<derived>] and its derivedNote is the note

    Examples:
      | operation | fields                                | count | keys                                            | derived   |
      | Sun       | "event" and "timeUtc"                 | 4     | "event", "timeUtc" and "source"                 | "timeUtc" |
      | Moon      | "event" and "timeUtc"                 | 4     | "event", "timeUtc" and "source"                 | "timeUtc" |
      | Ocean     | "sea_water_temperature" and "snapped" | 195   | "sea_water_temperature", "snapped" and "source" | "snapped" |
