Feature: README passages that say what the node does

  # Criterion 4
  Scenario: The pause and the too-early repeat
    Given the README
    When a reviewer reads the part on stored responses
    Then it gives "Requests to MET Norway are paused until <time>" as what an item gets during the pause after a 429 when the node holds no stored response for it
    And it gives "MET Norway allows this request again at <time>" as what an item gets when its request is repeated before its allowed time and the node holds no stored body for it, such as within 60 seconds of a 502, 503 or 504
    And no paragraph or list item that contains "429" contains "allows this request again"
    And it says that <time> is in UTC, in the form YYYY-MM-DDTHH:MM:SSZ, such as 2026-12-08T10:15:00Z

  # Criterion 5
  Scenario: No items for an answer with no features or time steps
    Given the README
    When a reviewer reads the part on empty results
    Then it says that an answer with no features or time steps, such as the alerts when none is active, gives no items in Simplified and in Selected Fields output
    And every sentence that contains "no items" and also "features", "time steps" or "alert" contains both "Simplified" and "Selected Fields"
    And it says that Raw output gives one item holding MET's answer

  # Criterion 6
  Scenario: Four items for each request
    Given the README
    When a reviewer reads the example for sun events
    Then every sentence that contains "four items" also contains "Simplified"
    And the example says that Raw output gives one item

  # Criterion 7
  Scenario: The host of the Contact
    Given the README
    When a reviewer reads the part on the credential
    Then it says that the host of the email address or web address must contain a dot
    And a sentence or list item of that part contains both "host" and "dot"

  # Criterion 8
  Scenario: New alerts from one poll
    Given the README
    When a reviewer reads the example for the weather alert trigger
    Then it says that a poll that finds new alerts starts the workflow once, with one item for each new alert
    And it contains "one item for each new" or "one item per new"
    And it does not contain "starts the workflow as one item"
