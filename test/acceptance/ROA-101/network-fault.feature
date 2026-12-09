Feature: Continue On Fail covers a request that fails on the network

  All scenarios use a usable credential and two input items. MET answers with a recorded file means
  the body of that file served with the status and headers given in its .meta.json. MET answers are
  given to the requests in the order they are sent. Paired with input item N means that the output
  item's paired item points to input index N, counting from 0.

  Fails on the network means that the HTTP helper n8n gives the node rejects that request with an
  Error whose message is socket hang up and whose code is ECONNRESET, before any answer.

  What the first input item alone gives with Continue On Fail off is the result of a separate run
  of the node, with fresh static data, the same settings, only the first input item and Continue On
  Fail off, in which its request fails on the network. When that run fails, the output items paired
  with input item 0 must be exactly one item with the key error and the message of that failure.
  When it does not fail, they must be the items it outputs.

  # Criterion 1 (R-ER-11, R-OUT-12)
  Scenario Outline: The second input item runs after the first request fails on the network
    Given a MET Norway Weather node with Resource "<resource>", Operation "<operation>", Output "Simplified" and Continue On Fail set
    When the node runs with two input items, the first with <first input> and the second with <second input>
    And the first request fails on the network and MET answers the second with the recorded response <good answer>
    Then exactly 2 requests are sent
    And the output for input item 0 is what the first input item alone gives with Continue On Fail off
    And <count> output items follow, the simplified items of <good answer>, each paired with input item 1

    Examples:
      | resource      | operation      | first input                                                            | second input                                                           | good answer          | count |
      | Forecast      | Get            | Latitude 59.9139, Longitude 10.7522                                    | Latitude 60.3913, Longitude 5.3221, Altitude 12                        | lf-compact-bergen    | 83    |
      | Nowcast       | Get            | Latitude 59.9139, Longitude 10.7522                                    | Latitude 60.3913, Longitude 5.3221                                     | nc-complete-bergen   | 23    |
      | Sun and Moon  | Get Sun Events | Latitude 60.3913, Longitude 5.3221, Date "2026-12-05", Offset "+01:00" | Latitude 60.3913, Longitude 5.3221, Date "2026-12-04", Offset "+01:00" | sr-sun-bergen-winter | 4     |
      | Weather Alert | Get Many       | Language "en", County "46"                                             | Language "en", Geographic Domain "marine"                              | ma-current-en-marine | 29    |

  # Criterion 2 (R-ER-11, R-CA-14, R-REQ-05)
  # MET would answer a second request with lf-compact-bergen, so the count of requests fails by its
  # count and not for want of an answer. The message of the second item is not fixed.
  Scenario: No request is sent again for the URL whose request failed on the network
    Given a MET Norway Weather node with Resource "Forecast", Operation "Get", Output "Simplified" and Continue On Fail set
    When the node runs with two input items, the first with Latitude 60.3913, Longitude 5.3221, Altitude 12 and the second with Latitude 60.3913, Longitude 5.3221, Altitude 12
    And the first request fails on the network and MET answers the second with the recorded response lf-compact-bergen
    Then exactly 1 request is sent
    And the output for input item 0 is what the first input item alone gives with Continue On Fail off
    And exactly 1 output item follows, holding only the key "error" with a text value, paired with input item 1
