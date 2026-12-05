Feature: Tide Get turns MET's text table into items

  All scenarios use the MET Norway Weather node with a usable credential, for one input item.
  A recorded file is served with the status and headers of its .meta.json.

  # Criterion 1 (R-TD-01)
  Scenario Outline: Harbour as typed and as sent
    Given the Tide resource with operation Get
    And Harbour <typed>
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/tidalwater/1.1/"
    And the query holds exactly harbor=<sent>

    Examples:
      | typed          | sent            |
      | "oslo"         | oslo            |
      | "OSLO  "       | oslo            |
      | " Bodø "       | bod%C3%B8       |
      | "Ny-Ålesund"   | ny-%C3%A5lesund |

  # Criterion 2 (R-TD-02)
  Scenario: Harbour narnia
    Given the Tide resource with operation Get and Harbour "narnia"
    And MET answers with the recorded response test/fixtures/tidalwater/tw-harbor-invalid.txt (status 400, X-ErrorClass "Parameter")
    When the node runs for one input item
    Then the item fails with an API error
    And the error description contains each of the 35 harbour names that the second line of the body lists after "possible values are", from "andenes" to "ålesund"
    And among them "bodø", "ny-ålesund" and "tromsø" appear in UTF-8 as MET sent them

  # Criterion 3 (R-TD-03)
  Scenario: Tide table for Oslo
    Given the Tide resource with operation Get, Harbour "oslo" and Output Simplified
    And MET answers with the recorded response test/fixtures/tidalwater/tw-harbor-oslo.txt (status 200, content type text/plain, no content encoding)
    When the node runs for one input item
    Then it outputs 721 items, one per data row, in the order of the body
    And the items hold, among others:
      | item | time                 | surge | tide | total | surgePercentile0 | surgePercentile25 | surgePercentile50 | surgePercentile75 | surgePercentile100 |
      | 1    | 2026-12-03T00:00:00Z | 0.15  | 0.25 | 0.4   | 0.1              | 0.15              | 0.15              | 0.15              | 0.2                |
      | 2    | 2026-12-03T00:10:00Z | 0.16  | 0.24 | 0.4   | 0.1              | 0.15              | 0.15              | 0.16              | 0.21               |
      | 721  | 2026-12-08T00:00:00Z | 0.02  | 0.09 | 0.11  | -0.21            | -0.11             | -0.04             | 0.01              | 0.12               |
    And every value in the numeric columns is a number, not a string

  # Criterion 4 (R-TD-03)
  Scenario: Row with -0.00
    Given the Tide resource with operation Get, Harbour "oslo" and Output Simplified
    And MET answers with the recorded response test/fixtures/tidalwater/tw-harbor-oslo.txt (status 200)
    When the node runs for one input item
    Then the item with time "2026-12-03T04:50:00Z" holds surge 0.11, tide -0.11 and total 0
    And its total is positive zero, not negative zero

  # Criterion 5 (R-TD-03)
  Scenario: Body that ends inside a row
    Given the Tide resource with operation Get, Harbour "oslo" and Output Simplified
    And MET answers with status 200, content type text/plain and a body made of lines 1 to 11 of test/fixtures/tidalwater/tw-harbor-oslo.txt followed by the line " 2026  12   3   0  20   0.16"
    When the node runs for one input item
    Then it outputs 2 items, with time "2026-12-03T00:00:00Z" and "2026-12-03T00:10:00Z"

  # Criterion 6 (R-TD-04)
  Scenario: Heading values for Oslo
    Given the Tide resource with operation Get, Harbour "oslo" and Output Simplified
    And MET answers with the recorded response test/fixtures/tidalwater/tw-harbor-oslo.txt (status 200)
    When the node runs for one input item
    Then every item holds harbour "OSLO", taken from the line after the "=====" line and trimmed
    And every item holds lastUpdated "2026-12-03T21:03:00Z", taken from the line " SIST OPPDATERT: 20261203 21:03 UTC "
    And every item holds units {"surge": "m", "tide": "m", "total": "m", "surgePercentile0": "m", "surgePercentile25": "m", "surgePercentile50": "m", "surgePercentile75": "m", "surgePercentile100": "m"}

  # Criterion 7 (R-TD-05)
  Scenario Outline: Heading line missing or changed
    Given the Tide resource with operation Get, Harbour "oslo" and Output Simplified
    And MET answers with status 200, content type text/plain and the body of test/fixtures/tidalwater/tw-harbor-oslo.txt <change>
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is "temporarily-unavailable"
    And the message is "MET Norway sent a response that could not be read"
    And no items are output

    Examples:
      | change                                        |
      | with line 9, the column heading line, removed |
      | with "TOTAL" in line 9 replaced by "SUM"      |
      | with "100p" removed from line 9               |

  # Criterion 8 (R-TD-05)
  Scenario: Heading present but no rows
    Given the Tide resource with operation Get, Harbour "oslo" and Output Simplified
    And MET answers with status 200, content type text/plain and a body made of lines 1 to 9 of test/fixtures/tidalwater/tw-harbor-oslo.txt
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is "temporarily-unavailable"
    And the message is "MET Norway sent a response that could not be read"
