Feature: Documentation redirects, HTML answers, unreadable bodies and 203 from MET Norway

  All scenarios use Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221,
  Altitude 12, Output Raw and a usable credential, for one input item. The first request
  therefore goes to https://api.met.no/weatherapi/locationforecast/2.0/compact with that query.
  A recorded file is served with the status and headers of its .meta.json. A response described
  in a scenario is made up by the test.

  Background:
    Given a MET Norway Weather API credential whose Contact is usable
    And Forecast Get with Detail Compact, Latitude 60.3913, Longitude 5.3221, Altitude 12 and Output Raw

  # Criterion 1 (R-REQ-06, R-ER-08)
  Scenario: A redirect to the documentation of MET is not followed
    Given MET answers the first request with test/fixtures/locationforecast/lf-unknown-endpoint.body
    And that response has status 302, an empty body and Location "https://api.met.no/weatherapi/locationforecast/2.0/documentation"
    When the node runs
    Then exactly one request is sent
    And the item fails with an input error
    And the failure cause is configuration-invalid
    And the message is "MET Norway does not recognise the request path"
    And the description advises updating the package

  # Criterion 2 (R-REQ-06, R-ER-08)
  Scenario Outline: Redirects that leave the weather API or point at documentation are not followed
    Given MET answers the first request with a 302 whose Location is "<location>"
    When the node runs
    Then exactly one request is sent
    And the item fails with an input error
    And the failure cause is configuration-invalid
    And the message is "MET Norway does not recognise the request path"

    Examples:
      | location                                                                                     |
      | https://api.met.no/weatherapi/nowcast/2.0/documentation                                      |
      | https://docs.api.met.no/doc/locationforecast/datamodel.html                                  |
      | https://api.met.no/doc/TermsOfService                                                        |
      | http://api.met.no/weatherapi/locationforecast/2.0/compact?lat=60.3913&lon=5.3221&altitude=12 |

  # Criterion 3 (R-REQ-06)
  Scenario: A redirect inside the weather API is followed
    Given MET answers the first request with the 302 described above
    And MET answers a GET to the Location address with test/fixtures/locationforecast/lf-compact-bergen.json
    When the node runs
    Then exactly two requests are sent, both with the GET method
    And the second goes to https://api.met.no/weatherapi/locationforecast/2.0/compact?altitude=12&lat=60.3913&lon=5.3221
    And the node outputs one item whose data deep-equals the parsed JSON of lf-compact-bergen.json

  # Criterion 4 (R-REQ-06)
  Scenario: At most three redirects are followed for one request
    Given MET answers every request with a 302 as described above
    When the node runs
    Then exactly four requests are sent, the first request and three followed redirects
    And no fifth request is sent
    And the item fails with an input error
    And the failure cause is configuration-invalid
    And the message is "MET Norway does not recognise the request path"

  # Criterion 5 (R-ER-08)
  Scenario: An HTML answer is not accepted as data
    Given MET answers the first request with the HTML response described above
    When the node runs
    Then exactly one request is sent
    And the item fails with an input error
    And the failure cause is configuration-invalid
    And the message is "MET Norway does not recognise the request path"

  # Criterion 5 (R-ER-08)
  Scenario: A failing status with an HTML body is reported by the status mapping
    Given MET answers the first request with the 503 HTML response described above
    When the node runs
    Then exactly one request is sent
    And the item fails with an API error
    And the failure cause is temporarily-unavailable
    And the message is "MET Norway is temporarily unavailable"

  # Criterion 6 (R-ER-09)
  Scenario Outline: A truncated body fails as unreadable
    Given MET answers the first request with status <status> and the truncated body described above
    When the node runs
    Then exactly one request is sent
    And the item fails with an API error
    And the failure cause is temporarily-unavailable
    And the message is "MET Norway sent a response that could not be read"

    Examples:
      | status |
      | 200    |
      | 203    |

  # Criterion 7 (R-ER-10)
  Scenario: A 203 gives its data with a warning
    Given MET answers the first request with the 203 response described above
    When the node runs
    Then the node outputs one item and does not fail
    And its data deep-equals the parsed JSON of lf-compact-bergen.json
    And its source.warning is "MET Norway marks this product version as deprecated or in beta."
