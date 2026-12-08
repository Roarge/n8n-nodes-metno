Feature: An empty Tide answer gives no items instead of failing as unreadable

  All scenarios use a usable credential and one input item. Every scenario sends the request
  /tidalwater/1.1/?harbor=oslo, the one test/fixtures/tidalwater/tw-harbor-oslo.txt was recorded
  for. Where Output is Selected Fields, Fields is total. The unreadable answer is an API error with
  failure cause temporarily-unavailable and the message MET Norway sent a response that could not
  be read.

  The answers of scenarios 1 to 3 are described and not recorded:
  status 204 with no body: status 204, no headers and an empty body.
  status 200 with an empty body: status 200, Content-Type text/plain;charset=UTF-8, Content-Length 0
  and an empty body.
  status 200 with a table and no rows: status 200, Content-Type text/plain;charset=UTF-8 and a body
  made of lines 1 to 9 of test/fixtures/tidalwater/tw-harbor-oslo.txt, the heading lines and the
  column heading line with no data row after them.

  # Criterion 1 (R-OUT-10)
  Scenario Outline: 204 and empty bodies for Tide
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Tide", Operation "Get", Harbour "oslo" and Output "<output>"
    When the node runs for one input item and MET answers with <answer>
    Then exactly one request is sent
    And the node outputs no items
    And the execution does not fail

    Examples:
      | output          | answer                        |
      | Simplified      | status 204 with no body       |
      | Raw             | status 204 with no body       |
      | Selected Fields | status 204 with no body       |
      | Simplified      | status 200 with an empty body |
      | Raw             | status 200 with an empty body |
      | Selected Fields | status 200 with an empty body |

  # Criterion 2 (R-OUT-10)
  Scenario Outline: 204 and empty bodies for Tide under Continue On Fail
    Given Continue On Fail on
    And a MET Norway Weather node with Resource "Tide", Operation "Get", Harbour "oslo" and Output "<output>"
    When the node runs for one input item and MET answers with <answer>
    Then exactly one request is sent
    And the node outputs no items, so no item has an error key

    Examples:
      | output          | answer                        |
      | Simplified      | status 204 with no body       |
      | Raw             | status 204 with no body       |
      | Selected Fields | status 204 with no body       |
      | Simplified      | status 200 with an empty body |
      | Raw             | status 200 with an empty body |
      | Selected Fields | status 200 with an empty body |

  # Criterion 3 (R-TD-05)
  Scenario Outline: A table with no rows is still unreadable
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Tide", Operation "Get", Harbour "oslo" and Output "<output>"
    When the node runs for one input item and MET answers with status 200 with a table and no rows
    Then exactly one request is sent
    And the node stops with the unreadable answer

    Examples:
      | output          |
      | Simplified      |
      | Raw             |
      | Selected Fields |

  # Criterion 3 (R-TD-05)
  Scenario: The recorded table still gives its rows
    Given Continue On Fail off
    And a MET Norway Weather node with Resource "Tide", Operation "Get", Harbour "oslo" and Output "Selected Fields" with Fields "total"
    When the node runs for one input item and MET answers with test/fixtures/tidalwater/tw-harbor-oslo.txt, served with the status and headers of its .meta.json
    Then the node outputs 721 items, each with exactly the keys "total" and "source"
    And the first item has total 0.4
