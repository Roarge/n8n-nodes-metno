Feature: Failing statuses from MET Norway give clear errors, and a 403 or 429 stops all further requests

  All scenarios use Forecast Get with Detail Compact and Output Raw. A described response is
  made up by the test, a recorded one is served with the status and headers of its .meta.json.

  Background:
    Given a MET Norway Weather API credential whose Contact is usable

  # Criterion 1 (R-ER-01)
  Scenario Outline: A 400 reports that MET did not accept the parameters
    Given Forecast Get with Latitude 60.3913 and Longitude 5.3221
    And MET answers with <file>
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is configuration-invalid
    And the message is "MET Norway did not accept the request parameters"
    And the description contains "<second line>"

    Examples:
      | file                                                | second line                                                                                    |
      | test/fixtures/locationforecast/lf-compact-lat91.txt | Invalid parameter 'lat': Illegal latitude value                                                |
      | test/fixtures/locationforecast/lf-compact-nolat.txt | Mandatory parameter 'lat' missing in call to Metno::WeatherAPI::Controller::Product::try {...} |

  # Criterion 2 (R-ER-02)
  Scenario: A 403 points to the Contact
    Given Forecast Get with Latitude 60.3913 and Longitude 5.3221
    And MET answers with the 403 response described above
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is credential-invalid
    And the message is "MET Norway refused the request"
    And the description names the Contact field and the MET Norway Weather API credential
    And the description advises against trying again soon

  # Criterion 3 (R-ER-03)
  Scenario: A 404 reports that MET has no data
    Given Forecast Get with Latitude 60.3913 and Longitude 5.3221
    And MET answers with the 404 response described above
    When the node runs for one input item
    Then the item fails with an API error
    And it has no failure cause
    And the message is "MET Norway has no data for this request"
    And the description contains "No data available for the requested time and place"

  # Criterion 4 (R-ER-04)
  Scenario: A 422 names the resource
    Given Forecast Get with Latitude 60.3913 and Longitude 5.3221
    And MET answers with the 422 response described above
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is configuration-invalid
    And the message is "The location is outside the area covered by Forecast"
    And the description contains "The location is outside the geographic area supported by the product."
    And the description names no area of coverage, containing none of "Norway", "Nordic" or "Europe"

  # Criterion 5 (R-ER-05)
  Scenario: A 429 asks the user to slow down
    Given Forecast Get with Latitude 60.3913 and Longitude 5.3221
    And MET answers with the 429 response described above
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is rate-limited
    And the error carries no retry time
    And the message is "MET Norway is limiting requests from this n8n instance"
    And the description tells the user to slow down and not to repeat the request at once

  # Criterion 6 (R-ER-06)
  Scenario Outline: A 502, 503 or 504 reports that MET is temporarily unavailable
    Given Forecast Get with Latitude 60.3913 and Longitude 5.3221
    And MET answers with status <status>
    When the node runs for one input item
    Then the item fails with an API error
    And the failure cause is temporarily-unavailable
    And the message is "MET Norway is temporarily unavailable"

    Examples:
      | status |
      | 502    |
      | 503    |
      | 504    |

  # Criterion 7 (R-ER-07)
  Scenario Outline: Any other failing status is reported by number
    Given Forecast Get with Latitude 60.3913 and Longitude 5.3221
    And MET answers with status <status> as described above
    When the node runs for one input item
    Then the item fails with an API error
    And it has no failure cause
    And the message is "MET Norway answered with status <status>"
    And the description contains "Request could not be served"
    And the description contains "Validation"

    Examples:
      | status |
      | 401    |
      | 405    |
      | 500    |

  # Criterion 8 (R-ER-12)
  Scenario: After a 403 nothing more is sent, even with Continue On Fail
    Given Forecast Get with Continue On Fail on
    And three input items: Latitude 60.3913 Longitude 5.3221 Altitude 12, then Latitude 59.9139 Longitude 10.7522, then Latitude 63.4305 Longitude 10.3951
    And MET answers the first request with test/fixtures/locationforecast/lf-compact-bergen.json
    And MET answers the second request with the 403 response of scenario 2
    When the node runs
    Then exactly two requests are sent
    And the first output item holds the parsed body of lf-compact-bergen.json in data
    And the second output item is {"error": "MET Norway refused the request"}
    And the third output item is {"error": "MET Norway refused the request"}

  # Criterion 9 (R-ER-12)
  Scenario Outline: After a 429 nothing more is sent
    Given Forecast Get
    And three input items: Latitude 60.3913 Longitude 5.3221, then Latitude 59.9139 Longitude 10.7522, then Latitude 63.4305 Longitude 10.3951
    And MET answers the first request with the 429 response of scenario 5
    When the node runs with Continue On Fail <setting>
    Then exactly one request is sent
    And <outcome>

    Examples:
      | setting | outcome                                                                                               |
      | off     | the execution fails with the message "MET Norway is limiting requests from this n8n instance"         |
      | on      | each of the three output items is {"error": "MET Norway is limiting requests from this n8n instance"} |

  # Criterion 10 (R-ER-12)
  Scenario: A server fault does not stop the remaining items
    Given Forecast Get with Continue On Fail on
    And two input items: Latitude 59.9139 Longitude 10.7522, then Latitude 60.3913 Longitude 5.3221 Altitude 12
    And MET answers the first request with status 503 as in scenario 6
    And MET answers the second request with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs
    Then exactly two requests are sent
    And the first output item is {"error": "MET Norway is temporarily unavailable"}
    And the second output item holds the parsed body of lf-compact-bergen.json in data
