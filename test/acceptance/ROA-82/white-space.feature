Feature: A 200 whose body is only white space is unreadable and never stored

  # ROA-82. R-ER-09, R-ER-11, R-CA-11, R-TR-06 and R-TR-08. See README.md in this directory.
  # All scenarios use a usable credential and, for the MET Norway Weather node, one input item, with
  # Continue On Fail off unless a scenario sets it. The unreadable answer is an API error with
  # failure cause temporarily-unavailable and the message MET Norway sent a response that could not
  # be read. The node runs with Resource Forecast, Operation Get, Latitude 60.3913, Longitude
  # 5.3221, Altitude 12 and Detail Compact, and Fields air_temperature where Output is Selected
  # Fields. A single space and a single line feed are status 200 with the headers Content-Type
  # application/json;charset=UTF-8, Last-Modified Thu, 03 Dec 2026 21:34:00 GMT and content-length,
  # and nothing else, and the one byte 0x20 or 0x0A as an uncompressed body.

  # Criterion 1 (R-ER-09)
  Scenario Outline: White space where JSON was expected
    Given a MET Norway Weather node with its settings and Output "<output>"
    And MET answers with <answer>
    When the node runs for one input item
    Then exactly one request is sent
    And the item fails with the unreadable answer

    Examples:
      | output          | answer             |
      | Simplified      | a single space     |
      | Simplified      | a single line feed |
      | Raw             | a single space     |
      | Raw             | a single line feed |
      | Selected Fields | a single space     |
      | Selected Fields | a single line feed |

  # Criterion 2 (R-ER-11)
  # Paired with input item 0 means that the output item's paired item points to input index 0.
  Scenario Outline: An error item instead of a stop
    Given Continue On Fail on
    And a MET Norway Weather node with its settings and Output "<output>"
    And MET answers with <answer>
    When the node runs for one input item
    Then exactly one request is sent
    And the node outputs exactly one item, {"error": "MET Norway sent a response that could not be read"}, paired with input item 0

    Examples:
      | output     | answer             |
      | Simplified | a single space     |
      | Simplified | a single line feed |
      | Raw        | a single space     |

  # Criterion 3 (R-CA-11)
  # One minute is well inside the next allowed time an answer that was stored would have.
  Scenario Outline: A new request one minute later
    Given a MET Norway Weather node with its settings and Output "Simplified"
    And the clock reads 2026-12-07T12:00:00Z
    And MET answers with <answer>
    And the node has run once, failed with the unreadable answer, and its static data was kept
    When the clock reads 2026-12-07T12:01:00Z and the node runs again in a new execution with the same settings
    And MET answers that request with test/fixtures/locationforecast/lf-compact-bergen.json
    Then exactly one request is sent, with no If-Modified-Since header
    And the node outputs 83 items

    Examples:
      | answer             |
      | a single space     |
      | a single line feed |

  # Criterion 4 (R-ER-09, R-TR-06, R-CA-11)
  # The If-Modified-Since of the last poll is the Last-Modified of the answer of 21:19:31, so the
  # answer of 21:35 left the stored entry of the feed as it was. The 24 items show that it left the
  # stored ids as they were.
  Scenario Outline: A poll answered with white space
    Given a MET Norway Weather Alert Trigger with Language "no" and Include Alerts Active at Start off
    And its first poll at 2026-12-03T21:19:31Z was answered with test/fixtures/metalerts/ma-current-nofilter.json
    And the clock reads 2026-12-03T21:35:00Z
    And MET answers with <answer>
    When n8n polls the trigger
    Then exactly one request is sent
    And the poll raises the unreadable answer
    And the trigger emits nothing
    When the clock reads 2026-12-03T21:51:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-current-nofilter-ims.json
    And n8n polls the trigger
    Then the request carries If-Modified-Since "Thu, 03 Dec 2026 21:18:33 GMT"
    And the trigger emits exactly the 24 items whose ids are not in test/fixtures/metalerts/ma-current-nofilter.json

    Examples:
      | answer             |
      | a single space     |
      | a single line feed |

  # Criterion 5 (R-TR-08, R-CA-11, R-ER-09)
  # One minute is well inside the 10 minutes a stored answer for example.json would have.
  Scenario Outline: A manual run answered with white space
    Given a MET Norway Weather Alert Trigger with Language "en"
    And the clock reads 2026-12-03T21:49:53Z
    And MET answers with <answer>
    When the trigger runs in manual mode
    Then exactly one request is sent
    And the run raises the unreadable answer
    When the clock reads 2026-12-03T21:50:53Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-example-en.json
    And the trigger runs in manual mode again
    Then exactly one request is sent, with no If-Modified-Since header
    And it returns 1 item with id "2.49.0.1.578.0.20240319110603.082" and sample true

    Examples:
      | answer             |
      | a single space     |
      | a single line feed |
