Feature: Every request goes to MET Norway by GET over HTTPS, one at a time
  MET's terms ask for HTTPS only, no HEAD, support for gzip, staying well below 20 requests a
  second and backing off at once when refused. The Contact in these scenarios is
  https://vaerlogg.no/kontakt. Scenarios that involve time run on a clock the test controls,
  starting at 0 ms.

  # Criterion 1, R-REQ-01 and R-REQ-02
  Scenario: The recorded Bergen forecast request goes out as MET expects
    Given a request for "/locationforecast/2.0/compact?lat=60.3913&lon=5.3221&altitude=12"
    And MET answers with the response recorded in test/fixtures/locationforecast/lf-compact-bergen.json and its .meta.json
    When the node sends the request
    Then exactly one request is sent
    And its method is GET
    And its URL is "https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=60.3913&lon=5.3221&altitude=12"
    And it carries "Accept-Encoding: gzip, deflate"
    And it carries the User-Agent built from the Contact
    And no request with method HEAD is sent at any point

  # Criterion 2, R-REQ-01
  Scenario Outline: Paths of other products keep their encoding and go to the HTTPS base
    Given a request for "<path>"
    And MET answers with status 200, "Content-Type: application/json" and the body "{}"
    When the node sends the request
    Then exactly one request is sent, by GET
    And its URL is "https://api.met.no/weatherapi" followed by "<path>" unchanged

    Examples:
      | path                                                                     |
      | /nowcast/2.0/complete?lat=60.3913&lon=5.3221                             |
      | /metalerts/2.0/current.json?lang=en                                      |
      | /sunrise/3.0/sun?lat=60.3913&lon=5.3221&date=2026-12-04&offset=%2B01:00  |
      | /tidalwater/1.1/?harbor=bod%C3%B8                                        |

  # Criterion 3, R-REQ-02
  Scenario: The compressed Bergen forecast is read as JSON
    Given MET answers with status 200, "Content-Type: application/json", "Content-Encoding: gzip" and a body that is the gzip compression of test/fixtures/locationforecast/lf-compact-bergen.json
    When the node sends the request and reads the body
    Then the body read is the JSON of test/fixtures/locationforecast/lf-compact-bergen.json
    And its "geometry.coordinates" is [5.3221, 60.3913, 12]
    And its "properties.meta.updated_at" is "2026-12-03T20:29:35Z"
    And its "properties.timeseries" holds 83 entries

  # Criterion 4, R-REQ-02
  Scenario: The uncompressed Oslo tide table is read as text
    Given MET answers with status 200, the content-type recorded in test/fixtures/tidalwater/tw-harbor-oslo.meta.json, no Content-Encoding and the body of test/fixtures/tidalwater/tw-harbor-oslo.txt
    When the node sends the request and reads the body
    Then the text read is identical to the fixture file, 57936 bytes long
    And its first line is " MET - PROGNOSER" with the leading space kept

  # Criterion 5, R-REQ-04
  Scenario: Three quick answers still leave the spacing in place
    Given one execution asks for three different requests at 0 ms
    And MET answers each request 10 ms after it starts
    When the node sends the requests
    Then the first request starts at 0 ms
    And the second starts no earlier than 200 ms
    And the third starts no earlier than 200 ms after the second

  # Criterion 6, R-REQ-04
  Scenario: Requests never overlap
    Given one execution asks for two different requests at 0 ms
    And MET answers the first 700 ms after it starts
    When the node sends the requests
    Then the second request starts no earlier than 700 ms
    And at no moment are two requests waiting for an answer

  # Criterion 7, R-REQ-04
  Scenario: A request that ends in a network fault still counts for the spacing
    Given one execution asks for two different requests at 0 ms
    And the connection for the first is reset 30 ms after it starts, before any answer
    When the node sends the requests
    Then the second request starts no earlier than 200 ms

  # Criterion 8, R-REQ-05
  Scenario Outline: Whatever the outcome, a request is sent once
    Given a request for "/locationforecast/2.0/compact?lat=60.3913&lon=5.3221"
    And the outcome of sending it is <outcome>
    When the node sends the request
    And the clock then moves on by 5 minutes
    Then exactly one request has been sent for that URL

    Examples:
      | outcome                                                                    |
      | status 403 with an empty body                                              |
      | status 429 with an empty body                                              |
      | status 500 with an empty body                                              |
      | status 503 with an empty body                                              |
      | status 504 with an empty body                                              |
      | status 200, a JSON content type and the first 100 bytes of the Bergen body |
      | a connection reset before any answer                                       |
      | a connection refused                                                       |
