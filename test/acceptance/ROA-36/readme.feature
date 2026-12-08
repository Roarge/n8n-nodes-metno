Feature: The README for users of the package

  # Criterion 1
  Scenario: A reader learns what to put in Contact and why
    Given the README
    When a reviewer reads the part on the credential
    Then it explains that MET Norway needs a way to reach the operator and may block a client it cannot contact
    And it says MET accepts an email address, or a web address with contact details such as a website or a repository link
    And it says a non-personal address is preferred
    And it lists what the node refuses: values over 200 characters or with control characters, MET's own example contacts, any value containing MyTestApp or mozilla, the generic client names okhttp, dalvik, fhttp and java, and reserved hosts such as example.com, localhost and names ending in .example, .test, .invalid or .localhost
    And it says MET logs the IP address of the n8n server and the coordinates requested

  # Criterion 2
  Scenario: Link and exact quotation
    Given the README
    Then it contains a link to "https://api.met.no/doc/TermsOfService"
    And it contains, character for character, the quotation "The Terms of Service constitute a legally binding agreement which must be read, understood and accepted by a human in authority before using our service."

  # Criterion 3
  Scenario: A reader can predict when the node asks MET and when it does not
    Given the README
    When a reviewer reads the part on stored responses
    Then it explains that each node keeps the last responses in its workflow static data and returns a stored response instead of asking MET too early
    And it explains the marker source.fromStore on items that come from the store
    And it gives the minimum intervals: never before MET's Expires, at least 5 minutes for any request, 30 minutes for Forecast in the Nordic area and 3 hours elsewhere, and 10 minutes for Weather Alert Get Many and Get Examples
    And it says that a stored CAP alert file is reused without asking MET again
    And it gives the pauses: 10 minutes for every request of the node after a 429, at least 60 seconds for the same request after a 502, 503 or 504, and none after a 403
    And it gives the size limits: no body over 512 kB is stored, at most 20 bodies and 1 MB per node, and timing kept for up to 200 requests
    And it gives the messages a user sees when a request is held back, "MET Norway allows this request again at <time>" and "Requests to MET Norway are paused until <time>"

  # Criterion 3
  Scenario: The known limits are stated
    Given the README
    When a reviewer reads the part on stored responses
    Then it says two nodes asking for the same data each send their own request
    And it says that it is not yet confirmed whether manual runs save static data, so a manual run may start with an empty store
    And it says the Nordic area is approximated by two boxes, which give the 3-hour interval to the southernmost part of Denmark, the Faroe Islands, Iceland and Svalbard and the 30-minute interval to part of Russian Karelia
    And it says MET does not state how its limit of 20 requests a second applies to a package shared by many installations

  # Criterion 4
  Scenario: Credit and licence
    Given the README
    Then it contains "Data from MET Norway"
    And it links to the NLOD 2.0 licence and the CC BY 4.0 licence
    And a reviewer finds that it explains the source.attribution and source.licenceUrl fields of every item
    And a reviewer finds that it explains that timeUtc (Sun and Moon) and snapped (Ocean Forecast) are derived fields computed by the package, listed in source.derived, and not the responsibility of MET Norway

  # Criterion 5
  Scenario: Independence statement
    Given the README
    When a reviewer reads it
    Then it states that the package is not made by or endorsed by MET Norway, Yr or NRK
    And nothing else in it suggests otherwise

  # Criterion 6
  Scenario: Scheduling and retries
    Given the README
    When a reviewer reads the advice on schedules
    Then it advises against schedules that run on the hour and recommends adding a few random minutes
    And it warns against n8n's Retry On Fail with short waits
    And it explains that the alert trigger sends at most one request every 10 minutes, whatever poll interval is set
    And it asks users to filter alert requests, by county, point or geographic domain for example, because MET calls the alert feed costly to produce

  # Criterion 7
  Scenario: Worked examples
    Given the README
    When a reviewer reads the usage part
    Then it holds an example for a forecast, an example for the weather alert trigger and an example for sun events
    And each example names the parameters to set, using the names the node shows
    And it mentions n8n's "Always Output Data" setting for operations that may return no items, such as alerts when none are active
