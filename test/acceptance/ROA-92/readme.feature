Feature: README on the port and the dot at the end of a Contact's host

  # Criterion 1
  Scenario: A colon with digits or nothing after it at the end of the host
    Given the README
    When a reviewer reads the part on the credential
    Then it says that in a web address a ":" at the end of the host with digits or nothing after it is not part of the host, so a Contact such as "https://team.org:" is accepted, and that a ":" with anything else after it is refused
    And it gives no Contact the node accepts as refused
    And it still says that an email address whose host holds a ":" is refused
    And no sentence or list item of that part contains "not followed by a port"
    And a sentence or list item of that part contains "port", "digits" and "nothing"

  # Criterion 2
  Scenario: One dot at the end of a host and MET's example contacts
    Given the README
    When a reviewer reads the part on the credential
    Then it says that one dot at the end of a host is dropped before the checks of the host, the check of the reserved hosts among them, so "ops@team.org." is accepted
    And it says that MET's example contacts are compared with the whole Contact as written, apart from its letter case
    And no sentence of that part says, or lets a reader take, that the dot is dropped before the comparison with MET's example contacts
    And no sentence or list item of that part contains "before these checks"
    And a sentence of that part contains both "one dot at the end" and "host"
    And a sentence of that part contains both "example contacts" and "whole Contact"
