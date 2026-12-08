Feature: The node as an AI agent tool, with clear English wording

  # Criterion 1
  Scenario: Tool use is declared on the action node only
    Given the nodes listed in the package
    When their descriptions are read
    Then the MET Norway Weather node declares usableAsTool true
    And no trigger node in the package declares usableAsTool

  # Criterion 2
  Scenario: The node description says what the node takes
    Given the MET Norway Weather node
    When its node description is read
    Then it contains "decimal degrees"
    And it states that the node cannot look up place names, containing the phrase "place name"

  # Criterion 2
  Scenario Outline: Every Latitude and Longitude description says the same
    Given a MET Norway Weather node with Resource "<resource>" and Operation "<operation>"
    When the descriptions of its Latitude and Longitude parameters are read
    Then each contains "decimal degrees" and the phrase "place name"

    Examples:
      | resource             | operation       |
      | Forecast             | Get             |
      | Nowcast              | Get             |
      | Weather Alert        | Get Many        |
      | Sun and Moon         | Get Sun Events  |
      | Sun and Moon         | Get Moon Events |
      | Ocean Forecast       | Get             |
      | Air Quality          | Get             |
      | Subseasonal Forecast | Get             |

  # Criterion 3
  Scenario: Descriptions carry an e.g. example
    Given every parameter of the MET Norway Weather node other than Resource and Operation, under every resource and operation, and other than County of Weather Alert Get Many
    When its description is read
    Then the description is not empty
    And it contains "e.g."
    And a reviewer confirms that it says what the value is and its unit or format

  # Criterion 4
  Scenario Outline: Conventions an agent could get wrong
    Given a MET Norway Weather node with Resource "<resource>" and Operation "Get"
    When the descriptions of the parameters shown for that operation are read
    Then at least one of them contains each of <phrases>

    Examples:
      | resource       | phrases                                   |
      | Forecast       | "coming from"                             |
      | Nowcast        | "coming from" and "radar"                 |
      | Ocean Forecast | "coming from" and "moving towards"        |

  # Criterion 5
  Scenario: The n8n conventions for booleans and placeholders
    Given every node and credential listed in the package
    When the parameters are read, including those inside collections and options
    Then every parameter of type boolean has a description starting with "Whether"
    And every placeholder starts with "e.g."

  # Criterion 6
  Scenario: Static descriptions
    Given every node and credential listed in the package
    When every description, hint and option description is read
    Then none contains the words "error", "problem", "failure" or "mistake", in any letter case and including plurals

  # Criterion 7
  Scenario Outline: Messages and descriptions of raised errors
    Given a MET Norway Weather node set up as <setup>
    When the node runs and <event>
    Then the item fails
    And neither the message nor the description contains the words "error", "problem", "failure" or "mistake", in any letter case and including plurals

    Examples:
      | setup                                                                 | event                                                                          |
      | Resource "Nowcast", Latitude 35.6762, Longitude 139.6503              | MET answers with the recorded response nc-complete-tokyo                       |
      | Resource "Air Quality", Location Type "Coordinates", Latitude 35.6762, Longitude 139.6503 | MET answers with the recorded response aq-point-tokyo |
      | Resource "Tide", Harbour "narnia"                                     | MET answers with the recorded response tw-harbor-invalid                       |
      | Resource "Forecast", Latitude 60.3913, Longitude 5.3221               | MET answers status 403, Content-Type "text/plain;charset=UTF-8", body "403 Forbidden" |
      | Resource "Forecast", Latitude 60.3913, Longitude 5.3221               | MET answers status 429, Content-Type "text/plain;charset=UTF-8", body "429"   |
      | Resource "Forecast", Latitude 60.3913, Longitude 5.3221               | MET answers status 503, Content-Type "text/plain;charset=UTF-8", body "503"   |
      | Resource "Forecast", Latitude 60.3913, Longitude 5.3221               | MET answers status 404, Content-Type "text/plain;charset=UTF-8", body "404 Not Found" |
      | Resource "Forecast", Latitude 91, Longitude 5.3221                    | nothing is sent, because the latitude is refused                               |
      | Resource "Forecast", Latitude 60.3913, Longitude 5.3221, with Contact "MyTestApp" in the credential | nothing is sent, because the Contact is refused  |

  # Criterion 8
  Scenario: The third item fails
    Given a MET Norway Weather node with Resource "Nowcast" and Operation "Get", without Continue On Fail
    When the node runs with three input items:
      | latitude | longitude |
      | 60.3913  | 5.3221    |
      | 60.3913  | 5.3221    |
      | 35.6762  | 139.6503  |
    And MET answers the Bergen request with the recorded response nc-complete-bergen and the Tokyo request with the recorded response nc-complete-tokyo
    Then the execution fails with an error whose item index is 2
    And the error's message is exactly "The location is outside the area covered by Nowcast"

  # Criterion 9
  Scenario: Review of the interface, messages and documentation
    Given the nodes and the credential listed in the package, the messages the node raises and the documentation in the repository
    When a reviewer reads every display name, description, option name, message and documentation page
    Then all are in English
    And Norwegian appears only in values that come from MET or quote MET, such as harbour names and the Frøya example

  # Criterion 10
  Scenario: Language default and option descriptions
    Given a MET Norway Weather node with Resource "Text Forecast" and Operation "Get"
    When its parameters are read
    Then Language is a parameter of its own, separate from Forecast Type, shown only when Forecast Type is "Coast" or "Sea"
    And Language defaults to English
    And the description of the Forecast Type option "Land Overview" contains "Norwegian" and states that the text is only in Norwegian
    And the description of the Forecast Type option "Severe Weather Outlook" contains "language" and states that MET does not say which language the text is in
    And the description of Forecast Type, or of its options "Coast" and "Sea", contains "Norwegian" and states that Coast and Sea text is in Norwegian when the Norwegian Language is chosen

  # Criterion 11
  Scenario: Alert text in Norwegian
    Given a MET Norway Weather node with Resource "Weather Alert", Operation "Get Many", Language "no" and Output "Simplified"
    When the node runs and MET answers with the recorded response ma-current-nofilter
    Then the first item has area "Frøya - Rørvik", eventAwarenessName "Kuling" and title "Kuling, gult nivå, Frøya - Rørvik, 2026-12-02T17:00:00+00:00, 2026-12-04T18:00:00+00:00"

  # Criterion 11
  Scenario: Air Quality location names
    Given a MET Norway Weather node with Resource "Air Quality", Operation "Get", Location Type "Coordinates", Latitude 60.3913, Longitude 5.3221 and Output "Simplified"
    When the node runs and MET answers with the recorded response aq-point-bergen
    Then the first item has locationName "Vaskerelven" and path "Vestland/Bergen/Bergen Sentrum/Vaskerelven"

  # Criterion 12
  Scenario: The descriptions that warn of Norwegian text
    Given the MET Norway Weather node
    When its descriptions are read
    Then the description of the Weather Alert Language option for Norwegian contains "Norwegian"
    And the description of the Air Quality operation contains "Norwegian" and refers to location names and paths
