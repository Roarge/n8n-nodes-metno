Feature: MET Norway Weather Alert Trigger emits new alerts by id

  # ROA-33. R-TR-01, R-TR-02, R-TR-03, R-TR-04. See README.md in this directory.

  # Criterion 1
  Scenario: Trigger node description
    Given the package's node list
    When the MET Norway Weather Alert Trigger node is read
    Then it is a polling trigger
    And it uses the MET Norway Weather API credential
    And it offers Language, Event, Incident Name, Geographic Domain, County, Latitude, Longitude, Risk Matrix Colour, Include Geometry and Include Alerts Active at Start
    And Language defaults to "en", and Include Geometry and Include Alerts Active at Start default to false

  # Criterion 2
  Scenario: Poll with filters
    Given a MET Norway Weather Alert Trigger with Language "en", Geographic Domain "land" and County "3"
    And MET answers with status 200, content type application/json and the body {"features":[],"lang":"en","lastChange":"2026-12-03T21:19:47+00:00","type":"FeatureCollection"}
    When n8n polls the trigger
    Then it sends one GET request to "https://api.met.no/weatherapi/metalerts/2.0/current.json"
    And the query holds exactly lang=en, geographicDomain=land and county=03, in any order

  # Criterion 3
  Scenario: First poll after activation
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its static data is empty
    And the clock reads 2026-12-03T21:19:31Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter.json (status 200, 31 features)
    When n8n polls the trigger
    Then one request is sent
    And the trigger emits nothing
    And a poll at 2026-12-03T21:51:53Z answered with test/fixtures/metalerts/ma-current-nofilter-ims.json emits exactly the 24 alerts of scenario 5

  # Criterion 4
  Scenario: First poll with alerts active at start
    Given a MET Norway Weather Alert Trigger with Language "no", Include Alerts Active at Start on and Include Geometry on
    And its static data is empty
    And the clock reads 2026-12-03T21:19:31Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter.json (status 200)
    When n8n polls the trigger
    Then it emits 31 items, one per feature
    And the item with id "2.49.0.1.578.0.20261203085756.068" holds awarenessLevel 3, awarenessColour "orange", awarenessTypeName "rain", county ["18", "55"], intervalStart "2026-12-03T23:00:00+00:00", lang "no" and capUrl "https://api.met.no/weatherapi/metalerts/2.0/current?cap=2.49.0.1.578.0.20261203085756.068"
    And the item with id "2.49.0.1.578.0.20261203191020.068" holds a geometry of type "MultiPolygon"
    And no item has a field named resources, altitude_above_sea_level or ceiling_above_sea_level

  # Criterion 5
  Scenario: Second poll half an hour later
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json (status 200, 37 features)
    When n8n polls the trigger
    Then it emits 24 items
    And their ids are exactly the ids of test/fixtures/metalerts/ma-current-nofilter-ims.json that do not occur in test/fixtures/metalerts/ma-current-nofilter.json
    And the item with id "2.49.0.1.578.0.261203220000.0847_1_0" holds type "Alert", area "C4" and awarenessColour "yellow"
    And the item with id "2.49.0.1.578.0.261203220000.0852_1_0" holds type "Update", awarenessLevel 1 and awarenessColour "green"
    And no item has id "2.49.0.1.578.0.20261203191020.068", which both bodies contain

  # Criterion 6
  Scenario: Same alerts, new timestamps
    Given a MET Norway Weather Alert Trigger with Language "no"
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:35:00Z
    And MET answers with status 200, content type application/json, Last-Modified "Thu, 03 Dec 2026 21:35:00 GMT" and the body of test/fixtures/metalerts/ma-current-nofilter.json with lastChange replaced by "2026-12-03T21:35:00+00:00"
    When n8n polls the trigger
    Then the trigger emits nothing

  # Criterion 7
  Scenario Outline: Old ids come back after a week
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And its second poll at 2026-12-03T21:51:53Z was answered with test/fixtures/metalerts/ma-current-nofilter-ims.json
    And it was not polled after that
    And the clock reads <time>
    And MET answers with status 200, content type application/json and the body of test/fixtures/metalerts/ma-current-nofilter.json
    When n8n polls the trigger
    Then it emits <count> items

    Examples:
      | time                 | count |
      | 2026-12-10T21:10:00Z | 0     |
      | 2026-12-10T21:30:00Z | 18    |

  # Criterion 8
  Scenario Outline: Polling floor
    Given a MET Norway Weather Alert Trigger with Language "no"
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads <time>
    And MET would answer with status 200 and the body of test/fixtures/metalerts/ma-current-nofilter-ims.json
    When n8n polls the trigger
    Then <requests> request is sent
    And it emits <count> items

    Examples:
      | time                 | requests | count |
      | 2026-12-03T21:20:31Z | no       | 0     |
      | 2026-12-03T21:25:00Z | no       | 0     |
      | 2026-12-03T21:30:00Z | one      | 24    |

  # Criterion 9
  Scenario: Poll after a failed request
    Given a MET Norway Weather Alert Trigger with Language "no"
    And its first poll at 2026-12-03T21:05:00Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And its next poll at 2026-12-03T21:19:31Z sent a request that MET answered with status 503 and an empty body
    And the clock reads 2026-12-03T21:25:00Z
    When n8n polls the trigger
    Then no request is sent
    And it emits nothing
