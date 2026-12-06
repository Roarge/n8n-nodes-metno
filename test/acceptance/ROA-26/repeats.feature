Feature: Serve repeats from the store and revalidate with If-Modified-Since

  A repeat before the next allowed time is answered from the node's store without contacting MET.
  A repeat after it is a conditional request with If-Modified-Since equal to the stored
  Last-Modified, and a 304 keeps the stored body and refreshes the timing.
  R-CA-06, R-CA-07, R-CA-08 and R-CA-09.

  Background:
    Given a MET Norway Weather node with Resource "Forecast", Operation "Get", Latitude 60.3913, Longitude 5.3221, Altitude 12, Detail "Compact" and Raw output
    And the node ran at 2026-12-03T21:18:29Z with an empty store
    And MET answered that request with the recorded response lf-compact-bergen
    And that first request carried no If-Modified-Since header
    And the next allowed time for the URL is therefore 2026-12-03T21:48:53Z

  # Criterion 1
  Scenario: No request is sent and the item is marked as from the store
    Given the clock reads 2026-12-03T21:30:00Z
    When the node runs again with the same parameters
    Then no request is sent
    And the node outputs one item whose data has the same content as test/fixtures/locationforecast/lf-compact-bergen.json
    And the item's source.fromStore is true
    And the item's source.fetchedAt is "2026-12-03T21:18:29Z"
    And the item's source.lastModified is "2026-12-03T21:18:28Z"
    And the item's source.revalidatedAt is null

  # Criterion 2
  Scenario Outline: Another spelling of the point is served, another request is not
    Given the clock reads 2026-12-03T21:30:00Z
    When the node runs with Latitude <latitude>, Longitude <longitude>, Altitude 12 and Detail "<detail>"
    Then <requests>
    And the item's source.fromStore is <from store>

    Examples:
      | latitude | longitude | detail   | requests                                                                                                                                       | from store |
      | 60.39134 | 5.32206   | Compact  | no request is sent                                                                                                                             | true       |
      | 60.3913  | 5.3221    | Complete | one request is sent for /locationforecast/2.0/complete with lat 60.3913, lon 5.3221 and altitude 12, and MET answers with the recorded response lf-complete-bergen | false      |

  # Criterion 3
  Scenario: The conditional request carries the stored Last-Modified
    Given the clock reads 2026-12-03T21:51:47Z
    When the node runs again with the same parameters
    Then one request is sent for "/weatherapi/locationforecast/2.0/compact" with lat 60.3913, lon 5.3221 and altitude 12
    And the request carries the header If-Modified-Since "Thu, 03 Dec 2026 21:18:28 GMT"
    When MET answers with the recorded response lf-compact-bergen-ims (status 200, new data)
    Then the node outputs one item whose data has the same content as lf-compact-bergen-ims.json
    And the item's source.fromStore is false
    And the item's source.lastModified is "2026-12-03T21:51:47Z"

  # Criterion 4
  Scenario: An unusual Last-Modified format is sent back unchanged
    Given a second node, separate from the background node, with the same parameters and an empty store
    And the second node ran at 2026-12-03T21:18:29Z and MET answered 200 with the body of lf-compact-bergen.json, Date "Thu, 03 Dec 2026 21:18:28 GMT", Expires "Thu, 03 Dec 2026 21:48:52 GMT" and Last-Modified "Thursday, 03-Dec-26 21:18:28 GMT"
    And the clock reads 2026-12-03T21:51:47Z
    When the second node runs again with the same parameters
    Then the request carries the header If-Modified-Since "Thursday, 03-Dec-26 21:18:28 GMT"

  # Criterion 5
  Scenario: Not modified
    Given the clock reads 2026-12-03T21:51:47Z
    When the node runs again with the same parameters
    And MET answers with this described response: status 304, empty body, Date "Thu, 03 Dec 2026 21:51:47 GMT", Expires "Thu, 03 Dec 2026 21:51:22 GMT", no Last-Modified header
    Then the node outputs one item whose data has the same content as lf-compact-bergen.json
    And the item's source.fromStore is true
    And the item's source.fetchedAt is "2026-12-03T21:18:29Z"
    And the item's source.revalidatedAt is "2026-12-03T21:51:47Z"
    And the item's source.lastModified is "2026-12-03T21:18:28Z"
    And the store entry for the URL still holds the body of lf-compact-bergen.json, status 200, Last-Modified "Thu, 03 Dec 2026 21:18:28 GMT" and fetchedAt 2026-12-03T21:18:29Z
    And the entry now holds Expires "Thu, 03 Dec 2026 21:51:22 GMT", Date "Thu, 03 Dec 2026 21:51:47 GMT" and the receipt time 2026-12-03T21:51:47Z
    And the entry holds revalidatedAt 2026-12-03T21:51:47Z
    And the entry holds the next allowed time 2026-12-03T22:21:47Z

  # Criterion 6
  Scenario: Served from the store until the new time, then revalidated again
    Given the node received the 304 of scenario 5 at 2026-12-03T21:51:47Z
    When the node runs again at 2026-12-03T22:00:00Z
    Then no request is sent
    And the item's source.fromStore is true and source.revalidatedAt is "2026-12-03T21:51:47Z"
    When the node runs again at 2026-12-03T22:21:48Z
    Then one request is sent with the header If-Modified-Since "Thu, 03 Dec 2026 21:18:28 GMT"

  # Criterion 7
  Scenario: Deprecated or beta versions are not revalidated
    Given a second node, separate from the background node, with the same parameters and an empty store
    And the second node ran at 2026-12-03T21:18:29Z and MET answered with status 203, the body of lf-compact-bergen.json and the recorded headers of lf-compact-bergen, including Last-Modified "Thu, 03 Dec 2026 21:18:28 GMT"
    When the second node runs again at 2026-12-03T21:30:00Z
    Then no request is sent and the item's source.fromStore is true
    When the second node runs again at 2026-12-03T21:51:47Z
    Then one request is sent
    And the request carries no If-Modified-Since header
