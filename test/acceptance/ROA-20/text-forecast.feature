Feature: Text Forecast Get

  Text Forecast fetches one of MET's written forecasts by Forecast Type, with Language for
  Coast and Sea. Simplified output gives one item per area with the properties exactly as MET
  sent them, the period from when.interval and the top-level fields of the collection.

  # Criterion 1
  Scenario Outline: Text forecast request
    Given the Text Forecast resource with operation Get
    And Forecast Type <type> and Language <language>
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/textforecast/3.0/<file>.json"
    And the request has no query parameters

    Examples:
      | type                   | language       | file                   |
      | Land Overview          | not offered    | landoverview           |
      | Coast                  | English        | coast_en               |
      | Coast                  | Norwegian      | coast_no               |
      | Sea                    | English        | sea_en                 |
      | Sea                    | Norwegian      | sea_no                 |
      | Sea in WMO Terms       | not offered    | sea_wmo                |
      | Severe Weather Outlook | not offered    | severe-weather-outlook |

  # Criterion 1
  Scenario Outline: Language is a separate parameter for Coast and Sea only
    Given the Text Forecast resource with operation Get and Forecast Type <type>
    When the node's parameters are read
    Then Language <shown>

    Examples:
      | type                   | shown                                              |
      | Coast                  | is shown, as a parameter of its own beside Forecast Type |
      | Sea                    | is shown, as a parameter of its own beside Forecast Type |
      | Land Overview          | is not shown                                       |
      | Sea in WMO Terms       | is not shown                                       |
      | Severe Weather Outlook | is not shown                                       |

  # Criterion 2
  Scenario: Sea forecast in English
    Given the Text Forecast resource with operation Get, Forecast Type Sea, Language English and Output Simplified
    And MET answers with the recorded response test/fixtures/textforecast/tf-sea-en.json (status 200)
    When the node runs for one input item
    Then it outputs 56 items, one per feature, in MET's order
    And the first item holds area "Inner Skagerrak"
    And the first item holds title "Forecast for Inner Skagerrak from Thursday, 3 December 22:00 to Saturday, 5 December 10:00"
    And the first item holds text "West 6. Slight or moderate. Dry and good. " with its trailing space
    And the first item holds wind_warning "", ice_warning "" and polarlow_warning "", each an empty string
    And the first item holds intervalStart "2026-12-03T22:00:00Z" and intervalEnd "2026-12-05T10:00:00Z"
    And the 15th item holds area "C4" and wind_warning "West gale 8 from Friday 18utc until 22utc"

  # Criterion 3
  Scenario: Collection fields of the sea forecast
    Given the Text Forecast resource with operation Get, Forecast Type Sea, Language English and Output Simplified
    And MET answers with the recorded response test/fixtures/textforecast/tf-sea-en.json (status 200)
    When the node runs for one input item
    Then every item holds lang "en" and lastChange "2026-12-03T21:40:16Z"
    And every item holds synoptic equal to the top-level "synoptic" of the response, 245 characters starting "Low 988 hPa, 76 N 04 W, moving NE"
    And no item has a field "type" or "features"

  # Criterion 4
  Scenario: Land overview in Norwegian
    Given the Text Forecast resource with operation Get, Forecast Type Land Overview and Output Simplified
    And MET answers with the recorded response test/fixtures/textforecast/tf-landoverview.json (status 200)
    When the node runs for one input item
    Then it outputs 36 items
    And the first item holds area "Østlandet", title "Varsel for Østlandet fra torsdag 3. desember 18:00 til fredag 4. desember 00:00" and text "Vestlig bris, frisk bris utsatte steder i vest. Oppholdsvær og perioder med sol."
    And the first item holds intervalStart "2026-12-03T18:00:00Z" and intervalEnd "2026-12-04T00:00:00Z"
    And every item holds lang "no" and lastChange "2026-12-03T16:28:23Z"
    And no item has a field "synoptic", "name" or "forecasttype"

  # Criterion 5
  Scenario: Extra field at the top of the collection
    Given the Text Forecast resource with operation Get, Forecast Type Land Overview and Output Simplified
    And MET answers with status 200, content type application/json and the body of test/fixtures/textforecast/tf-landoverview.json with the top-level field "issuedBy": "MET" added
    When the node runs for one input item
    Then every item holds issuedBy "MET", lang "no" and lastChange "2026-12-03T16:28:23Z"

  # Criterion 6
  Scenario: Include Geometry default
    Given the Text Forecast resource with operation Get
    When the node's parameters are read
    Then Include Geometry is a boolean whose default is false

  # Criterion 6
  Scenario: Include Geometry off
    Given the Text Forecast resource with operation Get, Forecast Type Sea, Language English and Output Simplified
    And Include Geometry left at its default
    And MET answers with the recorded response test/fixtures/textforecast/tf-sea-en.json (status 200)
    When the node runs for one input item
    Then none of the 56 items has a field "geometry"

  # Criterion 6
  Scenario Outline: Include Geometry switched on
    Given the Text Forecast resource with operation Get, Forecast Type <type>, Language <language>, Output Simplified and Include Geometry on
    And MET answers with the recorded response test/fixtures/textforecast/<file> (status 200)
    When the node runs for one input item
    Then every one of the <count> items holds geometry deeply equal to the geometry of its feature
    And the first item's geometry has type "Polygon" and its first position is <first position>

    Examples:
      | type          | language    | file                  | count | first position                           |
      | Sea           | English     | tf-sea-en.json        | 56    | [10.544333333333334, 57.760333333333335] |
      | Land Overview | not offered | tf-landoverview.json  | 36    | [9.7847, 58.93]                          |
