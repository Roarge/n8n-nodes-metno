Feature: The store's limits drop bodies in the right order and measure older entries
  A body revalidated by a 304 counts as used, the limit of 200 URLs keeps the entries that hold a
  body, and entries stored before the limits are measured like new ones.

  # Criterion 1
  Scenario: A body revalidated by a 304 outlives a body used before it
    Given a Forecast node with an empty store
    When it runs at 2026-12-03T11:00:00Z with Latitude 60.01
    And it runs at 2026-12-03T12:01:00Z with Latitude 60.02
    And it runs at 2026-12-03T12:02:00Z with 18 input items, Latitude 60.03 to 60.20 in steps of 0.01
    Then 20 requests have been sent and 20 bodies are stored
    When it runs at 2026-12-03T12:05:00Z with Latitude 60.01 and MET answers with a 304
    Then one request is sent, with If-Modified-Since "Thu, 03 Dec 2026 10:50:00 GMT"
    And the item's source.fromStore is true
    When it runs at 2026-12-03T12:06:00Z with Latitude 60.21
    Then one request is sent
    When it runs at 2026-12-03T12:07:00Z with Latitude 60.01
    Then no request is sent and the item's source.fromStore is true
    When it runs at 2026-12-03T12:07:10Z with Latitude 60.02
    Then no request is sent
    And the item fails with an input error whose message is "MET Norway allows this request again at 2026-12-03T12:31:00Z"

  # Criterion 2
  Scenario: An old entry with a body outlives newer entries without one
    Given a Forecast node with an empty store
    When it runs at 2026-12-03T12:00:00Z with Latitude 60.001
    And it runs at 2026-12-03T12:00:01Z with 199 input items, Latitude 60.002 to 60.200 in steps of 0.001, and MET answers each with a body of 600000 bytes
    Then 200 requests have been sent
    When it runs at 2026-12-03T12:05:00Z with Latitude 60.201 and MET answers with a body of 600000 bytes
    Then one request is sent
    When it runs at 2026-12-03T12:10:00Z with Latitude 60.001
    Then no request is sent and the item's source.fromStore is true

  # Criterion 2
  Scenario: A CAP file outlives the timing of newer URLs
    Given a MET Norway Weather node with an empty store
    When it runs at 2026-12-03T12:00:00Z with Resource "Weather Alert", Operation "Get" and the id "2.49.0.1.578.0.261203220000.0847_1_0"
    And MET answers with the recorded response ma-cap-first-alert
    And it runs at 2026-12-03T12:01:00Z as a Forecast node with Latitude 60.001
    And it runs at 2026-12-03T12:01:01Z as a Forecast node with Latitude 60.002
    And it runs at 2026-12-03T12:01:02Z as a Forecast node with 198 input items, Latitude 60.003 to 60.200 in steps of 0.001
    Then 201 requests have been sent
    When it runs at 2026-12-03T12:10:00Z with Resource "Weather Alert", Operation "Get" and the same id
    Then no request is sent and the item's source.fromStore is true
    When it runs at 2026-12-03T12:10:05Z as a Forecast node with Latitude 60.002
    Then no request is sent
    And the item fails with an input error whose message is "MET Norway allows this request again at 2026-12-03T12:31:01Z"
    When it runs at 2026-12-03T12:10:10Z as a Forecast node with Latitude 60.001
    Then one request is sent

  # Criterion 3
  Scenario: The total size counts the entries stored before the limits
    Given a Forecast node whose static data holds the three entries of the table
    When it runs at 2026-12-03T12:03:00Z with Latitude 60.04 and MET answers with a body of 300000 bytes
    Then one request is sent
    When it runs at 2026-12-03T12:04:00Z with Latitude 60.01
    Then no request is sent
    And the item fails with an input error whose message is "MET Norway allows this request again at 2026-12-03T12:30:00Z"
    When it runs at 2026-12-03T12:04:10Z with Latitude 60.02
    Then no request is sent and the item's source.fromStore is true
