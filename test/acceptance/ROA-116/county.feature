Feature: ROA-116 The alert trigger's County description gives its example with e.g.

  # Criterion 1 (R-AG-03, R-AL-02, R-AL-11)
  Scenario: County description of the alert trigger
    Given the MET Norway Weather Alert Trigger
    When the description of its County parameter is read
    Then it is exactly "The county code, one or two digits, e.g. 3 or 46. One digit is sent with a leading zero, so 3 goes out as 03. A county code MET does not know gives no alerts rather than a refusal."
