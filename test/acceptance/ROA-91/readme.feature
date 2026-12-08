Feature: README passages on refused contacts, request spacing and the terms

  # Criterion 1
  Scenario: Every kind of Contact the node refuses
    Given the README
    When a reviewer reads the part on the credential
    Then it names, in words a user understands, every kind of Contact that checkContact refuses, as this issue lists them, and gives no Contact the node accepts as refused
    And it says that MET's example contacts, MyTestApp, mozilla and the generic client names are refused in any letter case
    And it gives "The Contact in the MET Norway Weather API credential cannot be used" as the message of the error the node stops with, and "Enter an email address or a web address where MET Norway can reach whoever runs this n8n instance." as its description
    And the part contains "The Contact in the MET Norway Weather API credential cannot be used" in that letter case
    And a sentence or list item of that part contains "is empty"
    And a sentence or list item of that part contains "one @"
    And a sentence or list item of that part contains "before the @"
    And a sentence or list item of that part contains "no host"
    And a sentence or list item of that part contains both "host" and "space"
    And a sentence or list item of that part contains both "begins with a dot" and "two dots in a row"
    And the part still lists every form of Contact it lists now, and a sentence or list item of it still contains both "host" and "dot"

  # Criterion 2
  Scenario: One form for every item of the list
    Given the README
    When a reviewer reads the list of refused contacts
    Then every item of it is a sentence of its own, or every item of it is a part of the sentence that introduces the list
    And either every item of it begins with a capital letter and ends with a full stop, or every item of it begins with a lower-case letter, is one sentence, and ends with a full stop only when it is the last item

  # Criterion 3
  Scenario: A human in authority accepts the terms
    Given the README
    When a reviewer reads the part on the terms
    Then it says, outside the quotation, that MET's terms are to be read, understood and accepted by a human in authority before the node is used, in the quotation's words
    And it adds no reading of who counts as a human in authority
    And no sentence of that part contains "you must read and accept them"
    And a paragraph of that part other than the one that holds the quotation contains "authority"
    And it still links to "https://api.met.no/doc/TermsOfService" and holds the quotation of R-DOC-02 character for character

  # Criterion 4
  Scenario: Requests of one run, of several runs in one execution and of executions at the same time
    Given the README
    When a reviewer reads the part on what the node does
    Then it says that a node sends the requests of one run one at a time, at least 200 ms apart
    And it says that within one execution two MET Norway Weather nodes, or the runs of one node that runs several times, as in a loop, each keep their own spacing, so nothing holds the requests of one run 200 ms from those of another
    And it still says that executions of the node that run at the same time each keep their own spacing, so their requests are not spaced from each other
    And no sentence of the README contains both "200 ms" and "requests of one execution"
    And a paragraph or list item of that part contains "200 ms", "one run" and "loop"
    And every paragraph or list item of the README that contains "200 ms" contains "one execution" and "same time"
    And it still says that MET does not state how its limit of 20 requests a second applies to a package shared by many installations
