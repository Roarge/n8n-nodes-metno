Feature: The change log says when Weather Alert Get asks for a CAP file again

  The change log is CHANGELOG.md, read with backticks and asterisks removed. The entry is the list
  item of the change log that contains ROA-98, and the change log holds exactly one such list
  item. A sentence is a run of text that ends with ". ", "? " or "! ", or at the end of the list
  item, and "e.g." does not end one. Phrases are compared in any letter case. The steps check the
  phrases the scenarios give, and a reviewer reads the rest.

  # Criterion 1 (R-CA-03)
  Scenario: The next allowed time of a CAP file
    Given the change log
    When a reviewer reads the entry
    Then it says that the next allowed time of a CAP file is the later of the receipt time plus the time from its Date to its Expires, and the receipt time plus five minutes
    And it does not give the time written in Expires as the next allowed time
    And no sentence of the entry contains "later of Expires"
    And a sentence of the entry contains "receipt", "Date" and "Expires"

  # Criterion 2 (R-CA-10, R-CA-12)
  Scenario: A CAP file in the store and a CAP file whose body has left it
    Given the change log
    When a reviewer reads the entry
    Then it says that a CAP file whose body is in the store is returned from the store without a request, whatever its Expires
    And it says that a CAP file is asked for again only when its body is not in the store, for example after the limits of the store have removed it, and not before its next allowed time
    And no sentence of the entry contains "asked for again at its Expires"
    And a sentence of the entry contains "store", "body" and "again"
