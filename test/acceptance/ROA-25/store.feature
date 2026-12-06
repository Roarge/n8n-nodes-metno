Feature: A store of last responses and the next allowed request time

  Each workflow node keeps, in its own workflow static data, one entry per normalised request URL
  with the body and timing MET last sent and the next time the node may ask for that URL again.
  R-CA-01, R-CA-02, R-CA-03, R-CA-04, R-CA-05 and R-CA-11.

  # Criterion 1
  Scenario: The store records body, status and timing of a Forecast response
    Given the clock reads 2026-12-03T21:18:29Z
    And a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail "Compact"
    And the node's workflow static data is empty
    When the node runs once
    And MET answers with the recorded response lf-compact-bergen
    Then the node's workflow static data holds exactly one entry, for the URL "https://api.met.no/weatherapi/locationforecast/2.0/compact?altitude=12&lat=60.3913&lon=5.3221"
    And the entry holds a body with the same content as test/fixtures/locationforecast/lf-compact-bergen.json
    And the entry holds status 200
    And the entry holds Last-Modified "Thu, 03 Dec 2026 21:18:28 GMT" exactly as received
    And the entry holds fetchedAt 2026-12-03T21:18:29Z
    And the entry holds Expires "Thu, 03 Dec 2026 21:48:52 GMT" and Date "Thu, 03 Dec 2026 21:18:28 GMT" exactly as received
    And the entry holds the receipt time 2026-12-03T21:18:29Z
    And the entry holds no revalidatedAt time
    And the entry holds the next allowed time 2026-12-03T21:48:53Z

  # Criterion 2
  Scenario: Two Forecast nodes in one workflow do not share entries
    Given a workflow with two MET Norway Weather nodes, "Forecast A" and "Forecast B", both with Resource "Forecast", Operation "Get", Latitude 60.3913, Longitude 5.3221, Altitude 12 and Detail "Compact"
    And both nodes have empty workflow static data
    When "Forecast A" runs at 2026-12-03T21:18:29Z and MET answers with the recorded response lf-compact-bergen
    And "Forecast B" runs at 2026-12-03T21:18:35Z and MET answers with the recorded response lf-compact-bergen
    Then two requests were sent, one by each node
    And the static data of "Forecast A" holds one entry with receipt time 2026-12-03T21:18:29Z and next allowed time 2026-12-03T21:48:53Z
    And the static data of "Forecast B" holds one entry with receipt time 2026-12-03T21:18:35Z and next allowed time 2026-12-03T21:48:59Z

  # Criterion 3
  Scenario Outline: Parameters sorted by name, coordinates as sent, empty parameters left out
    Given the clock reads 2026-12-03T21:18:29Z
    And a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude <latitude>, Longitude <longitude>, Altitude <altitude> and Detail "<detail>"
    And the node's workflow static data is empty
    When the node runs once
    And MET answers 200 with the body and headers of the recorded response lf-compact-bergen
    Then the node's workflow static data holds exactly one entry, for the URL "<normalised URL>"

    Examples:
      | latitude | longitude | altitude | detail   | normalised URL                                                                                   |
      | 60.3913  | 5.3221    | 12       | Compact  | https://api.met.no/weatherapi/locationforecast/2.0/compact?altitude=12&lat=60.3913&lon=5.3221 |
      | 60.39134 | 5.32206   | 12       | Compact  | https://api.met.no/weatherapi/locationforecast/2.0/compact?altitude=12&lat=60.3913&lon=5.3221 |
      | 60.3913  | 5.3221    | (empty)  | Complete | https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=60.3913&lon=5.3221            |

  # Criterion 3
  Scenario: Two spellings of the same point share one entry
    Given the node of scenario 1 ran at 2026-12-03T21:18:29Z with Latitude 60.3913, Longitude 5.3221 and Altitude 12, and MET answered with lf-compact-bergen
    When the same node runs at 2026-12-03T21:51:47Z with Latitude 60.39134, Longitude 5.32206 and Altitude 12
    And MET answers with the recorded response lf-compact-bergen-ims
    Then the node's workflow static data still holds exactly one entry, for the URL "https://api.met.no/weatherapi/locationforecast/2.0/compact?altitude=12&lat=60.3913&lon=5.3221"

  # Criterion 4
  Scenario: Expires is moved to the local clock using Date
    Given the clock reads 2026-12-03T21:20:00Z
    And the Forecast node of scenario 1 with an empty store
    When the node runs once
    And MET answers with the recorded response lf-compact-bergen, whose Date is "Thu, 03 Dec 2026 21:18:28 GMT" and Expires "Thu, 03 Dec 2026 21:48:52 GMT"
    Then the entry holds the next allowed time 2026-12-03T21:50:24Z

  # Criterion 5
  Scenario Outline: The first term falls back to the receipt time
    Given the clock reads 2026-12-03T21:18:29Z
    And the Forecast node of scenario 1 with an empty store
    When the node runs once
    And MET answers 200 with the body of lf-compact-bergen.json, Last-Modified "Thu, 03 Dec 2026 21:18:28 GMT", Expires <expires> and Date <date>
    Then the entry holds the next allowed time 2026-12-03T21:48:29Z

    Examples:
      | expires                         | date                            |
      | (header absent)                 | "Thu, 03 Dec 2026 21:18:28 GMT" |
      | "Thu, 03 Dec 2026 21:48:52 GMT" | (header absent)                 |
      | "0"                             | "Thu, 03 Dec 2026 21:18:28 GMT" |

  # Criterion 6
  Scenario Outline: The floor applies when Expires is near or already past
    Given the clock reads 2026-12-03T21:19:16Z
    And a MET Norway Weather node with Resource "Nowcast", Operation "Get", Latitude 60.3913 and Longitude 5.3221, and an empty store
    When the node runs once
    And MET answers 200 with the body of nc-complete-bergen.json, Last-Modified "Thu, 03 Dec 2026 21:16:54 GMT", Expires <expires> and Date <date>
    Then the entry holds the next allowed time 2026-12-03T21:24:16Z

    Examples:
      | expires                         | date                            | note                              |
      | "Thu, 03 Dec 2026 21:19:54 GMT" | "Thu, 03 Dec 2026 21:19:15 GMT" | as recorded in nc-complete-bergen |
      | "Thu, 03 Dec 2026 21:18:48 GMT" | "Thu, 03 Dec 2026 21:19:16 GMT" | Expires 28 seconds before Date    |

  # Criterion 7
  Scenario Outline: 30 minutes inside the two Nordic boxes, 3 hours elsewhere
    Given the clock reads 2026-12-03T12:00:00Z
    And a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude <latitude>, Longitude <longitude>, no Altitude and Detail "Compact", and an empty store
    When the node runs once
    And MET answers 200 with the body of lf-compact-bergen.json, Date "Thu, 03 Dec 2026 12:00:00 GMT" and Expires "Thu, 03 Dec 2026 12:01:00 GMT"
    Then the entry holds the next allowed time <next allowed>

    Examples:
      | latitude | longitude | next allowed         | why                                       |
      | 60.3913  | 5.3221    | 2026-12-03T12:30:00Z | inside the first box                      |
      | 55       | 4         | 2026-12-03T12:30:00Z | corner of the first box, bounds inclusive |
      | 71.5     | 20        | 2026-12-03T12:30:00Z | corner of the first box                   |
      | 60       | 31.5      | 2026-12-03T12:30:00Z | corner of the second box                  |
      | 54.99996 | 10        | 2026-12-03T12:30:00Z | rounds to 55 before the check             |
      | 54.9999  | 10        | 2026-12-03T15:00:00Z | just south of the first box               |
      | 60.3913  | 3.9999    | 2026-12-03T15:00:00Z | just west of the first box                |
      | 59.9999  | 25        | 2026-12-03T15:00:00Z | just south of the second box              |
      | 60       | 31.5001   | 2026-12-03T15:00:00Z | just east of the second box               |
      | 71.5001  | 10        | 2026-12-03T15:00:00Z | just north of both boxes                  |
      | 35.6762  | 139.6503  | 2026-12-03T15:00:00Z | Tokyo                                     |

  # Criterion 8
  Scenario: Get Many waits at least 10 minutes
    Given the clock reads 2026-12-03T21:50:44Z
    And a MET Norway Weather node with Resource "Weather Alert", Operation "Get Many", Language "en" and no filters, and an empty store
    When the node runs once
    And MET answers with the recorded response ma-current-en, whose Date is "Thu, 03 Dec 2026 21:50:44 GMT" and Expires "Thu, 03 Dec 2026 21:52:59 GMT"
    Then the node's workflow static data holds one entry, for the URL "https://api.met.no/weatherapi/metalerts/2.0/current.json?lang=en"
    And the entry holds the next allowed time 2026-12-03T22:00:44Z

  # Criterion 9
  Scenario: New data from MET replaces every field
    Given the entry of scenario 1, stored at 2026-12-03T21:18:29Z
    And the clock reads 2026-12-03T21:51:47Z
    When the same node runs again
    And MET answers with the recorded response lf-compact-bergen-ims (status 200)
    Then the entry holds a body with the same content as lf-compact-bergen-ims.json
    And the entry holds status 200 and Last-Modified "Thu, 03 Dec 2026 21:51:47 GMT"
    And the entry holds fetchedAt 2026-12-03T21:51:47Z and the receipt time 2026-12-03T21:51:47Z
    And the entry holds Expires "Thu, 03 Dec 2026 22:23:30 GMT" and Date "Thu, 03 Dec 2026 21:51:47 GMT"
    And the entry holds no revalidatedAt time
    And the entry holds the next allowed time 2026-12-03T22:23:30Z

  # Criterion 10
  Scenario: A response from a deprecated or beta version is stored
    Given the clock reads 2026-12-03T21:18:29Z
    And the Forecast node of scenario 1 with an empty store
    When the node runs once
    And MET answers with status 203, the body of lf-compact-bergen.json and the recorded headers of lf-compact-bergen
    Then the entry holds status 203, Last-Modified "Thu, 03 Dec 2026 21:18:28 GMT" and the next allowed time 2026-12-03T21:48:53Z

  # Criterion 11
  Scenario Outline: A failing or unreadable response does not touch the entry
    Given the entry of scenario 1, stored at 2026-12-03T21:18:29Z
    And the clock reads 2026-12-03T21:51:47Z
    When the same node runs again
    And MET answers <response>
    Then the item fails
    And every field of the entry is as it was after scenario 1, including the next allowed time 2026-12-03T21:48:53Z

    Examples:
      | response                                                                                                                                               |
      | status 500, Content-Type "text/plain;charset=UTF-8", body "500 Internal Server Error"                                                                  |
      | status 404, Content-Type "text/plain;charset=UTF-8", body "404 Not Found"                                                                              |
      | status 403, Content-Type "text/plain;charset=UTF-8", body "403 Forbidden"                                                                              |
      | status 200, Content-Type "application/json", the recorded headers of lf-compact-bergen-ims and only the first 1000 bytes of lf-compact-bergen-ims.json |

  # Criterion 12
  Scenario: Nothing is stored for a URL whose first answer fails
    Given the clock reads 2026-12-03T12:00:00Z
    And a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude 35.6762, Longitude 139.6503, no Altitude and Detail "Complete", and an empty store
    When the node runs once
    And MET answers status 404 with Content-Type "text/plain;charset=UTF-8" and body "404 Not Found"
    Then the item fails
    And the node's workflow static data holds no entry for "https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=35.6762&lon=139.6503"
