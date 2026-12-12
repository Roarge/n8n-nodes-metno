Feature: Codex files and light and dark icons for the nodes and the credential

  # Criterion 1 (R-REL-05)
  Scenario: Categories Miscellaneous and Utility
    Given the built package
    When the codex file n8n reads for every node listed in the package is opened
    Then the file exists
    And its categories are exactly "Miscellaneous" and "Utility"

  # Criterion 2 (R-REL-06)
  Scenario: Icon files of nodes and the credential
    Given the built package
    When the icon of every node and credential listed in the package is read
    Then it names a light variant and a dark variant
    And both are files ending in ".svg" that exist in the built package
    And the light and the dark variant are different files
    And in each file the root element's viewBox has equal width and height, or, without a viewBox, its width and height attributes are equal

  # Criterion 3
  Scenario: No icon warning
    Given the repository
    When lint runs as npm run check runs it
    Then it reports no warning of the rule @n8n/community-nodes/icon-prefer-themed-variants

  # Criterion 4 (R-REL-06). The comparison is left to review. The steps only check that the icons
  # have been read.
  Scenario: Review of the artwork
    Given the light and dark icons of every node and the credential
    When a reviewer compares them with MET Norway's logo, Yr's logo and Yr's weather symbols
    Then none copies or imitates them

  # Criterion 5 (R-REL-08)
  Scenario: Names and display names
    Given the package name, and the name and display name of every node and credential listed in the package
    Then none contains the word "Yr", in any letter case
