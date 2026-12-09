Feature: Weather Alert Get takes no product minimum
  The next allowed time of a Weather Alert Get entry is computed by R-CA-03 with a product minimum
  of zero, so it is the later of Expires moved to the local clock and five minutes after the receipt.

  # ROA-98. R-CA-01, R-CA-03, R-CA-05, R-CA-12, R-CA-13. See README.md in this directory.

  # Criterion 1
  Scenario: The next allowed time of a CAP file follows its Expires
    Given the clock reads 2026-12-03T21:51:00Z
    And a Weather Alert Get node with an empty store
    When it runs with the first id
    And MET answers with the recorded response ma-cap-first-alert
    Then exactly one request is sent
    And the node's workflow static data holds one entry, for the URL "https://api.met.no/weatherapi/metalerts/2.0/current?cap=2.49.0.1.578.0.261203220000.0847_1_0"
    And the entry holds the next allowed time 2026-12-03T21:58:12Z

  # Criterion 2
  Scenario: A CAP file is asked for again after its body has left the store
    Given a Weather Alert Get node with an empty store
    When it runs at 2026-12-03T21:51:00Z with the first id
    And MET answers with the recorded response ma-cap-first-alert
    And it runs at 2026-12-03T21:52:00Z with 20 input items, the ids 2.49.0.1.578.0.261203220000.0847_2_0 to 2.49.0.1.578.0.261203220000.0847_2_19
    And MET answers each request with the recorded response ma-cap-first-alert
    Then 21 requests have been sent and 20 bodies are stored
    And the entry of the first id holds no body
    When it runs at 2026-12-03T21:57:00Z with the first id
    Then no request is sent
    And the item fails with an input error whose message is "MET Norway allows this request again at 2026-12-03T21:58:12Z"
    When it runs at 2026-12-03T21:59:00Z with the first id
    And MET answers with the recorded response ma-cap-first-alert
    Then exactly one request is sent, with no If-Modified-Since header
    And the node outputs one item whose source.fromStore is false
