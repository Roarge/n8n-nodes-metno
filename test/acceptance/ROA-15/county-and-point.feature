Feature: Weather Alert Get Many pads one-digit counties and refuses half a point

  County takes one or two digits and is sent with two, so 3 goes out as 03. Any other County
  value is refused before a request. Latitude and Longitude are sent together or not at all,
  and one without the other is refused before a request (R-AL-02, R-AL-03).

  # Criterion 1
  # The response is the one the issue describes. It is not recorded.
  Scenario Outline: County padded to two digits
    Given the Weather Alert resource with operation Get Many
    And Language "en" and County "<county>"
    And MET answers with status 200, content type application/json and the body {"features":[],"lang":"en","lastChange":"2026-12-03T21:19:47+00:00","type":"FeatureCollection"}
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/metalerts/2.0/current.json"
    And the query holds exactly lang=en and county=<sent>

    Examples:
      | county | sent |
      | 3      | 03   |
      | 03     | 03   |
      | 9      | 09   |

  # Criterion 2
  Scenario: County 46
    Given the Weather Alert resource with operation Get Many
    And Language "en" and County "46"
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-en-county46.json (status 200, empty features)
    When the node runs for one input item
    Then the query holds exactly lang=en and county=46, as in the recorded request
    And the item does not fail

  # Criterion 3
  Scenario Outline: County refused
    Given the Weather Alert resource with operation Get Many
    And County "<county>"
    When the node runs for one input item
    Then no request is sent
    And the item fails with an input error

    Examples:
      | county | why                      |
      | 123    | three digits             |
      | 4a     | a letter                 |
      | -3     | a sign                   |
      | 3.0    | a decimal point          |
      | 03,46  | two codes in one value   |

  # Criterion 4
  # The response is the one the issue describes. It is not recorded.
  Scenario: No county
    Given the Weather Alert resource with operation Get Many
    And Language "en" and County left empty
    And MET answers with status 200, content type application/json and the body {"features":[],"lang":"en","lastChange":"2026-12-03T21:19:47+00:00","type":"FeatureCollection"}
    When the node runs for one input item
    Then the query holds exactly lang=en
    And the item does not fail

  # Criterion 5
  Scenario: Point filter for Bergen
    Given the Weather Alert resource with operation Get Many
    And Language "en", Latitude 60.3913 and Longitude 5.3221
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-en-bergen.json (status 200, empty features)
    When the node runs for one input item
    Then the query holds exactly lat=60.3913, lon=5.3221 and lang=en, in any order
    And the item does not fail

  # Criterion 6
  # empty means the parameter is left empty.
  Scenario Outline: Half a point
    Given the Weather Alert resource with operation Get Many
    And Latitude <latitude> and Longitude <longitude>
    When the node runs for one input item
    Then no request is sent
    And the item fails with an input error

    Examples:
      | latitude | longitude |
      | 60.3913  | empty     |
      | empty    | 5.3221    |
