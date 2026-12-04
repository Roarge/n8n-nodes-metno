Feature: The User-Agent is built from the package version and the Contact
  MET identifies clients by the User-Agent header and needs both the software and a way to
  reach the person running it.

  # Criterion 1, R-ID-03
  Scenario: A web address Contact gives the full User-Agent
    Given the Contact is "https://vaerlogg.no/kontakt"
    And the version in package.json is read by the test
    When the node builds the User-Agent
    Then the value is "n8n-nodes-metno/" followed by that version, one space and "https://vaerlogg.no/kontakt"
    And with version 0.1.0 the value is exactly "n8n-nodes-metno/0.1.0 https://vaerlogg.no/kontakt"

  # Criterion 2, R-ID-03
  Scenario: Spaces, a tab and a line break around the Contact do not reach the header
    Given the Contact is a line feed, two spaces, "https://vaerlogg.no/kontakt", a tab and a space
    When the node builds the User-Agent
    Then the value is "n8n-nodes-metno/" followed by the version, one space and "https://vaerlogg.no/kontakt"
    And the value contains no tab, no line feed and no trailing space

  # Criterion 3, R-ID-03
  Scenario Outline: No scheme is added and letter case is kept
    Given the Contact is "<contact>"
    When the node builds the User-Agent
    Then the value is "n8n-nodes-metno/" followed by the version, one space and "<contact>"

    Examples:
      | contact                      |
      | vaerlogg.no                  |
      | https://VaerLogg.no/Kontakt  |

  # Criterion 4, R-ID-03
  Scenario: An email Contact appears as typed after the version
    Given the Contact is made of the local part "Drift" and the host "VaerLogg.no"
    When the node builds the User-Agent
    Then the value is "n8n-nodes-metno/" followed by the version, one space, "Drift", "@" and "VaerLogg.no"
