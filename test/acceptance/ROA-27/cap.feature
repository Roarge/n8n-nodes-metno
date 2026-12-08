Feature: Get one weather alert as CAP with a purpose-written reader

  # Criterion 1
  Scenario: Get by id
    Given the Weather Alert resource with operation Get
    And the alert is given as "2.49.0.1.578.0.261203220000.0847_1_0"
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/metalerts/2.0/current"
    And the query holds exactly cap=2.49.0.1.578.0.261203220000.0847_1_0

  # Criterion 2
  Scenario Outline: Get by URL
    Given the Weather Alert resource with operation Get
    And the alert is given as "<url>"
    When the node runs for one input item
    Then it sends one GET request to "https://api.met.no/weatherapi/metalerts/2.0/current"
    And the query holds exactly cap=2.49.0.1.578.0.261203220000.0847_1_0

    Examples:
      | url                                                                                                  |
      | https://api.met.no/weatherapi/metalerts/2.0/current?cap=2.49.0.1.578.0.261203220000.0847_1_0         |
      | https://api.met.no/weatherapi/metalerts/2.0/current?lang=en&cap=2.49.0.1.578.0.261203220000.0847_1_0 |

  # Criterion 3
  Scenario Outline: Alert id refused
    Given the Weather Alert resource with operation Get
    And the alert is given as "<id>"
    When the node runs for one input item
    Then no request is sent
    And the item fails with an input error

    Examples:
      | id                                              | why                    |
      | 2.49.0.1.578.0.261203220000.0847_1_0&lang=no    | ampersand and equals   |
      | 2.49.0.1.578.0.261203220000.0847 1 0            | spaces                 |
      | ../current.json                                 | slash                  |
      | 2.49.0.1.578.0.261203220000.0847_1_0#x          | hash                   |

  # Criterion 4
  Scenario: Simplified CAP for the first English alert
    Given the Weather Alert resource with operation Get and Output Simplified
    And the alert is given as "2.49.0.1.578.0.261203220000.0847_1_0"
    And MET answers with the recorded response test/fixtures/metalerts/ma-cap-first-alert.xml (status 200, content type application/xml)
    When the node runs for one input item
    Then it outputs 1 item
    And the item's fields are exactly identifier, sent, status, msgType, info, xml and source
    And the item holds identifier "2.49.0.1.578.0.261203220000.0847_1_0", sent "2026-12-03T21:40:31+00:00", status "Actual" and msgType "Alert"
    And info is a list of 2 entries, in this order:
      | language | event  | severity | certainty | onset                     | expires                   | headline                                                          | areaDesc |
      | no       | Kuling | Moderate | Likely    | 2026-12-04T18:00:00+00:00 | 2026-12-04T22:00:00+00:00 | Kuling, C4, 04 desember 18:00 UTC til 04 desember 22:00 UTC.      | ["C4"]   |
      | en-GB    | Gale   | Moderate | Likely    | 2026-12-04T18:00:00+00:00 | 2026-12-04T22:00:00+00:00 | Gale Force, C4, 04 December 18:00 UTC to 04 December 22:00 UTC.   | ["C4"]   |
    And each info entry holds exactly the fields language, event, severity, certainty, onset, expires, headline and areaDesc
    And xml is the whole recorded body as a string, byte for byte

  # Criterion 5
  Scenario: Prefixed CAP with two areas and no onset
    Given the Weather Alert resource with operation Get and Output Simplified
    And the alert is given as "2.49.0.1.578.0.1"
    And MET answers with status 200, content type application/xml and this body:
      """
      <?xml version="1.0" encoding="UTF-8"?>
      <cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
        <cap:identifier>2.49.0.1.578.0.1</cap:identifier>
        <cap:sent>2026-12-03T10:00:00+00:00</cap:sent>
        <cap:status>Actual</cap:status>
        <cap:msgType>Alert</cap:msgType>
        <cap:info>
          <cap:language>en-GB</cap:language>
          <cap:event>Gale</cap:event>
          <cap:severity>Moderate</cap:severity>
          <cap:certainty>Likely</cap:certainty>
          <cap:expires>2026-12-04T22:00:00+00:00</cap:expires>
          <cap:area><cap:areaDesc>C4</cap:areaDesc></cap:area>
          <cap:area><cap:areaDesc>D2</cap:areaDesc></cap:area>
        </cap:info>
      </cap:alert>
      """
    When the node runs for one input item
    Then the item holds identifier "2.49.0.1.578.0.1", sent "2026-12-03T10:00:00+00:00", status "Actual" and msgType "Alert"
    And info is a list of 1 entry holding language "en-GB", event "Gale", severity "Moderate", certainty "Likely", expires "2026-12-04T22:00:00+00:00" and areaDesc ["C4", "D2"]
    And that entry has no field named onset or headline

  # Criterion 6
  Scenario: Entities, CDATA and whitespace in the default namespace
    Given the Weather Alert resource with operation Get and Output Simplified
    And the alert is given as "2.49.0.1.578.0.2"
    And MET answers with status 200, content type application/xml and this body:
      """
      <?xml version="1.0" encoding="UTF-8"?>
      <alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
        <identifier>2.49.0.1.578.0.2</identifier>
        <sent>2026-12-03T10:00:00+00:00</sent>
        <status>Actual</status>
        <msgType>Update</msgType>
        <info>
          <language>en-GB</language>
          <event>Wind &amp; rain</event>
          <severity>Moderate</severity>
          <certainty>Likely</certainty>
          <headline><![CDATA[Gale &amp; <rain>]]></headline>
          <area>
            <areaDesc>
              Fr&#248;ya &lt;coast&gt; &quot;north&quot; &apos;x&apos; Hitra &#xF8;
            </areaDesc>
          </area>
        </info>
      </alert>
      """
    When the node runs for one input item
    Then the item holds msgType "Update"
    And the info entry holds event "Wind & rain"
    And the info entry holds headline "Gale &amp; <rain>"
    And the info entry holds areaDesc with one text: Frøya <coast> "north" 'x' Hitra ø

  # Criterion 7
  Scenario: Same alert asked for the next morning
    Given the Weather Alert resource with operation Get and Output Simplified
    And the alert is given as "2.49.0.1.578.0.261203220000.0847_1_0"
    And the clock reads 2026-12-03T21:51:00Z
    And MET answers with the recorded response test/fixtures/metalerts/ma-cap-first-alert.xml and the headers of its .meta.json (Expires "Thu, 03 Dec 2026 21:58:12 GMT", Last-Modified "Thu, 03 Dec 2026 21:40:31 GMT")
    And the node has run once and its static data was kept
    When the clock reads 2026-12-04T09:00:00Z and the node runs again in a new execution for the same alert
    Then no request is sent
    And it outputs 1 item with identifier "2.49.0.1.578.0.261203220000.0847_1_0" and two info entries, as in scenario 4

  # Criterion 8
  Scenario: Stored by id, asked for by URL
    Given the node has stored the CAP file of "2.49.0.1.578.0.261203220000.0847_1_0" as in scenario 7
    When the clock reads 2026-12-04T09:00:00Z and the node runs in a new execution with the alert given as "https://api.met.no/weatherapi/metalerts/2.0/current?cap=2.49.0.1.578.0.261203220000.0847_1_0"
    Then no request is sent
    And it outputs 1 item with identifier "2.49.0.1.578.0.261203220000.0847_1_0"

  # Criterion 9
  Scenario: Different alert after a stored one
    Given the node has stored the CAP file of "2.49.0.1.578.0.261203220000.0847_1_0" as in scenario 7
    When the node runs in a new execution with the alert given as "2.49.0.1.578.0.261203220000.0848_1_0"
    Then it sends one GET request whose query holds exactly cap=2.49.0.1.578.0.261203220000.0848_1_0

  # Criterion 10
  Scenario: The Get option of Weather Alert
    Given a MET Norway Weather node with Resource "Weather Alert"
    When the options of its Operation parameter are read
    Then it offers the option "Get" with value "get" and action "Get a weather alert by ID"

  # Criterion 11
  Scenario Outline: A 200 answer that is not a CAP file
    Given the Weather Alert resource with operation Get and Output <output>
    And the alert is given as "2.49.0.1.578.0.261203220000.0847_1_0"
    And MET answers with status 200, content type <content type> and the body <body>
    When the node runs for one input item
    Then exactly one request is sent
    And the item fails with an API error
    And the failure cause is "temporarily-unavailable"
    And the message is "MET Norway sent a response that could not be read"

    Examples:
      | output     | content type     | body                  |
      | Simplified | application/xml  | not xml at all        |
      | Simplified | application/xml  | <rss><channel/></rss> |
      | Simplified | application/json | {"a":1}               |
      | Raw        | application/xml  | not xml at all        |
      | Raw        | application/xml  | <rss><channel/></rss> |
      | Raw        | application/json | {"a":1}               |

  # Criterion 12
  Scenario Outline: An error item instead of a stop
    Given Continue On Fail on
    And the Weather Alert resource with operation Get and Output <output>
    And the alert is given as "2.49.0.1.578.0.261203220000.0847_1_0"
    And MET answers with status 200, content type <content type> and the body <body>
    When the node runs for one input item
    Then exactly one request is sent
    And the node outputs exactly one item, {"error": "MET Norway sent a response that could not be read"}, paired with input item 0

    Examples:
      | output     | content type     | body                  |
      | Simplified | application/xml  | not xml at all        |
      | Simplified | application/xml  | <rss><channel/></rss> |
      | Simplified | application/json | {"a":1}               |
      | Raw        | application/xml  | not xml at all        |
      | Raw        | application/xml  | <rss><channel/></rss> |
      | Raw        | application/json | {"a":1}               |

  # Criterion 13
  Scenario Outline: The next execution asks MET again
    Given the Weather Alert resource with operation Get and Output Simplified
    And the alert is given as "2.49.0.1.578.0.261203220000.0847_1_0"
    And the clock reads 2026-12-03T21:51:00Z
    And MET answers with status 200, content type <content type> and the body <body>
    And the node has run once, failed with the unreadable answer, and its static data was kept
    When the clock reads 2026-12-04T09:00:00Z and the node runs again in a new execution for the same alert
    And MET answers that request with the recorded response test/fixtures/metalerts/ma-cap-first-alert.xml and the headers of its .meta.json
    Then exactly one request is sent, whose query holds exactly cap=2.49.0.1.578.0.261203220000.0847_1_0
    And it outputs 1 item with identifier "2.49.0.1.578.0.261203220000.0847_1_0" and two info entries, as in scenario 4

    Examples:
      | content type     | body                  |
      | application/xml  | not xml at all        |
      | application/xml  | <rss><channel/></rss> |
      | application/json | {"a":1}               |

  # Criterion 14
  Scenario Outline: A body built to slow the reader down
    Given the Weather Alert resource with operation Get and Output Simplified
    And the alert is given as "2.49.0.1.578.0.261203220000.0847_1_0"
    And MET answers at once with status 200, content type application/xml and a body of <text> repeated <times> times, <size> bytes in all
    When the node runs for one input item
    Then the item fails with the unreadable answer
    And the run ends within one second of its start

    Examples:
      | text        | times | size |
      | <![CDATA[   | 1000  | 9000 |
      | <!--        | 2000  | 8000 |
