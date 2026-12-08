Feature: README passages on the terms, the Contact and the spacing of requests

  # Criterion 1
  Scenario: Requests sent by other means
    Given the README
    When a reviewer reads the part on the terms
    Then it says that MET's terms are to be read and accepted before the node is used, as the quotation says
    And it does not contain "accept them when you use"
    And it says that a request sent to MET Norway by other means, such as n8n's HTTP Request node, goes through none of the node's store, minimum intervals, pauses or spacing, and that MET's terms apply to it as well
    And a sentence of that part contains both "other means" and "store"
    And no sentence of the README contains both "use the node" and "other means"
    And it still links to "https://api.met.no/doc/TermsOfService" and holds the quotation of R-DOC-02 character for character

  # Criterion 2
  Scenario: What MET logs and how it reaches the operator
    Given the README
    When a reviewer reads the part on the credential
    Then it says that MET logs the IP address of the n8n server and the coordinates requested
    And it says that MET reaches the operator through the Contact that the node sends in the User-Agent header, and does not give the logging as the reason
    And a sentence of that part contains "logs", "IP address" and "coordinates"
    And no sentence of that part contains both "logs" and "reach"

  # Criterion 3
  Scenario: Requests of one execution and of executions at the same time
    Given the README
    When a reviewer reads the part on what the node does
    Then it says that the node sends the requests of one execution one at a time, at least 200 ms apart
    And it says that executions of the node that run at the same time each keep their own spacing, so their requests are not spaced from each other
    And a paragraph or list item of that part contains "200 ms"
    And every paragraph or list item of the README that contains "200 ms" contains "one execution" and "same time"
    And it still says that MET does not state how its limit of 20 requests a second applies to a package shared by many installations

  # Criterion 4
  Scenario: No semicolon in the README
    Given the README
    When a reviewer reads the part on the credential
    Then the README holds no semicolon anywhere
    And the part still lists every form of Contact the node refuses, as it does now
    And a sentence or list item of that part contains both "host" and "dot"
