Feature: A body that is not JSON is unreadable, whatever its content type

  All scenarios use a usable credential and one input item, and Continue On Fail is off unless a
  scenario sets it. The unreadable answer is an API error with failure cause
  temporarily-unavailable and the message MET Norway sent a response that could not be read. MET
  answers with a body that is not JSON means status 200, only the headers content-type and
  content-length, and the body as plain UTF-8 bytes, uncompressed. These answers are described
  and not recorded. MET answers with a recorded file means the body of that file served with the
  status and headers given in its .meta.json. Its settings are those of the table of the issue for
  the resource and operation. Where Output is Selected Fields, Fields is air_temperature for
  Forecast and area for Weather Alert. R-ER-09, R-ER-11 and R-CA-11.

  # Criterion 1 (R-ER-09)
  Scenario Outline: Plain text where JSON was expected
    Given a MET Norway Weather node with Resource "<resource>", Operation "<operation>", its settings and Output "Simplified"
    And MET answers with a body that is not JSON: content type "text/plain;charset=UTF-8" and the body "not json"
    When the node runs for one input item
    Then exactly one request is sent
    And the item fails with the unreadable answer

    Examples:
      | resource             | operation       |
      | Forecast             | Get             |
      | Nowcast              | Get             |
      | Weather Alert        | Get Many        |
      | Sun and Moon         | Get Sun Events  |
      | Sun and Moon         | Get Moon Events |
      | Ocean Forecast       | Get             |
      | Air Quality          | Get             |
      | Subseasonal Forecast | Get             |
      | Text Forecast        | Get             |

  # Criterion 2 (R-ER-09)
  Scenario Outline: Raw and Selected Fields
    Given a MET Norway Weather node with Resource "<resource>", Operation "<operation>", its settings and Output "<output>"
    And MET answers with a body that is not JSON: content type "<content type>" and the body "<body>"
    When the node runs for one input item
    Then exactly one request is sent
    And the item fails with the unreadable answer

    Examples:
      | resource      | operation | output          | content type             | body           |
      | Forecast      | Get       | Raw             | text/plain;charset=UTF-8 | not json       |
      | Forecast      | Get       | Raw             | application/xml          | not xml at all |
      | Forecast      | Get       | Selected Fields | text/plain;charset=UTF-8 | not json       |
      | Forecast      | Get       | Selected Fields | application/xml          | not xml at all |
      | Weather Alert | Get Many  | Raw             | text/plain;charset=UTF-8 | not json       |
      | Weather Alert | Get Many  | Raw             | application/xml          | not xml at all |
      | Weather Alert | Get Many  | Selected Fields | text/plain;charset=UTF-8 | not json       |
      | Weather Alert | Get Many  | Selected Fields | application/xml          | not xml at all |

  # Criterion 3 (R-ER-11)
  # Paired with input item 0 means that the output item's paired item points to input index 0.
  Scenario Outline: An error item instead of a stop
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "<resource>", Operation "<operation>", its settings and Output "Simplified"
    And MET answers with a body that is not JSON: content type "text/plain;charset=UTF-8" and the body "not json"
    When the node runs for one input item
    Then exactly one request is sent
    And the node outputs exactly one item, {"error": "MET Norway sent a response that could not be read"}, paired with input item 0

    Examples:
      | resource             | operation       |
      | Forecast             | Get             |
      | Nowcast              | Get             |
      | Weather Alert        | Get Many        |
      | Sun and Moon         | Get Sun Events  |
      | Sun and Moon         | Get Moon Events |
      | Ocean Forecast       | Get             |
      | Air Quality          | Get             |
      | Subseasonal Forecast | Get             |
      | Text Forecast        | Get             |

  # Criterion 4 (R-CA-11)
  # One minute is well inside the next allowed time an answer that was stored would have. Each
  # recording was made for the request its row sends.
  Scenario Outline: A new request one minute later
    Given a MET Norway Weather node with Resource "<resource>", Operation "<operation>", its settings and Output "Simplified"
    And the clock reads 2026-12-07T12:00:00Z
    And MET answers with a body that is not JSON: content type "text/plain;charset=UTF-8" and the body "not json"
    And the node has run once, failed with the unreadable answer, and its static data was kept
    When the clock reads 2026-12-07T12:01:00Z and the node runs again in a new execution with the same settings
    And MET answers that request with test/fixtures/<recording>
    Then exactly one request is sent
    And the node outputs <count> items

    Examples:
      | resource             | operation       | recording                                | count |
      | Forecast             | Get             | locationforecast/lf-compact-bergen.json  | 83    |
      | Nowcast              | Get             | nowcast/nc-complete-bergen.json          | 23    |
      | Weather Alert        | Get Many        | metalerts/ma-current-en-marine.json      | 29    |
      | Sun and Moon         | Get Sun Events  | sunrise/sr-sun-bergen-winter.json        | 4     |
      | Sun and Moon         | Get Moon Events | sunrise/sr-moon-bergen-winter.json       | 4     |
      | Ocean Forecast       | Get             | oceanforecast/of-complete-sea.json       | 195   |
      | Air Quality          | Get             | airqualityforecast/aq-point-bergen.json  | 57    |
      | Subseasonal Forecast | Get             | subseasonal/ss-complete-bergen.json      | 26    |
      | Text Forecast        | Get             | textforecast/tf-landoverview.json        | 36    |
