Feature: A body that cannot be decoded is unreadable, with Continue On Fail on or off

  All scenarios use a usable credential and Output Simplified. MET answers with a recorded file
  means the body of that file served with the status and headers given in its .meta.json. A
  response described in a scenario is not recorded. Paired with input item n means that the output
  item's paired item points to input index n, counting from 0. The unreadable answer is an API
  error with failure cause temporarily-unavailable and the message MET Norway sent a response that
  could not be read.

  The bodies of the examples, made up by the test:
  corrupt gzip: the ten bytes 1f 8b 08 00 00 00 00 00 00 03, a gzip header, followed by 64 bytes of ff.
  gzip cut off: test/fixtures/metalerts/ma-current-en-marine.json compressed with gzip, of which only
  the first 500 bytes are sent.
  corrupt deflate: the two bytes 78 9c, a zlib header, followed by 64 bytes of ff.

  # Criterion 1 (R-ER-09)
  # The responses are described.
  Scenario Outline: A body that cannot be decoded is unreadable
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Weather Alert", Operation "Get Many", Language "en" and Geographic Domain "marine"
    And MET answers with status 200, content-type "application/json", content-encoding "<encoding>" and the <body> body
    When the node runs for one input item
    Then exactly one request is sent
    And the node stops with the unreadable answer

    Examples:
      | body            | encoding |
      | corrupt gzip    | gzip     |
      | gzip cut off    | gzip     |
      | corrupt deflate | deflate  |

  # Criterion 2 (R-ER-09, R-ER-11)
  # The answer to the first item is described. ma-current-en.json holds 37 alerts. The issue names
  # this scenario with the apostrophe form of the body of the first item. The name is reworded
  # only to keep the apostrophe out of it.
  Scenario Outline: The body of the first item cannot be decoded and the second item still runs
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "Weather Alert" and Operation "Get Many"
    And two input items, the first with Language "en" and Geographic Domain "marine", and the second with Language "en" alone
    And MET answers the request of the first item with status 200, content-type "application/json", content-encoding "<encoding>" and the <body> body
    And MET answers the request of the second item with test/fixtures/metalerts/ma-current-en.json
    When the node runs
    Then exactly two requests are sent, one for each input item
    And the first output item is exactly {"error": "MET Norway sent a response that could not be read"}, paired with input item 0
    And the remaining output items are the simplified items of ma-current-en.json, each paired with input item 1

    Examples:
      | body            | encoding |
      | corrupt gzip    | gzip     |
      | gzip cut off    | gzip     |
      | corrupt deflate | deflate  |
