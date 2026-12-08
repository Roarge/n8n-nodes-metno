Feature: README passages on empty results, sun events and the store's limits

  # Criterion 1
  Scenario: An Ocean Forecast for a point on land
    Given the README
    When a reviewer reads the part on empty results
    Then it says that an Ocean Forecast for a point on land, which MET answers with no time steps, fails the item with "There is no ocean forecast for this location" in Simplified and Selected Fields output, instead of giving no items
    And it says that Raw output gives one item holding MET's answer
    And a sentence or list item of that part contains both "Ocean Forecast" and "There is no ocean forecast for this location"
    And every sentence of the README that contains "no items" and also "features", "time steps" or "alert" contains both "Simplified" and "Selected Fields"

  # Criterion 2
  Scenario: Four items in Simplified and Selected Fields output
    Given the README
    When a reviewer reads the example for sun events
    Then it says that each request gives four items in Simplified and in Selected Fields output
    And it says that Raw output gives one item for each request
    And every sentence of the README that contains "four items" contains both "Simplified" and "Selected Fields"

  # Criterion 3
  Scenario: A body removed and a timing removed
    Given the README
    When a reviewer reads the part on what the node does
    Then it gives "MET Norway allows this request again at <time>" for a body that was over 512 kB, or was removed to keep the store within 20 bodies and 1 MB, as its timing stays
    And the paragraph or list item that contains "allows this request again" contains "512 kB", "20 bodies" and "1 MB", and does not contain "store limits"
    And it says that the node keeps the timing of at most 200 URLs, and that a request for a URL whose timing was removed under that limit is sent again even before its allowed time
    And a sentence or list item of that part contains "200", "timing" and "again"
    And no paragraph or list item that contains "429" contains "allows this request again"
