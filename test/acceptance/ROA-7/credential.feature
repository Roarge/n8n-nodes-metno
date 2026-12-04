Feature: The MET Norway Weather API credential with Contact and its test
  Each n8n installation has its own operator, and MET needs to reach that operator, so the
  contact comes from a credential and never from the package. The usable Contact in these
  scenarios is https://vaerlogg.no/kontakt. Where a scenario writes the version, it means the
  version field of the repository's package.json.

  # Criterion 1, R-ID-01
  Scenario: The credential form shows a single required Contact field
    Given the credential types the package provides
    When a user creates a credential of type "MET Norway Weather API"
    Then the package provides exactly one credential type, with display name "MET Norway Weather API"
    And the form has exactly one field, with display name "Contact"
    And Contact is required
    And Contact is a text field shown as plain text, not as a password field

  # Criterion 2, R-ID-02
  Scenario: A new credential has no contact filled in
    When a user creates a credential of type "MET Norway Weather API"
    Then the Contact field's default value is the empty text

  # Criterion 3, R-ID-07
  Scenario: Running without a credential
    Given no MET Norway Weather API credential is selected
    When the node is about to send a request to MET Norway
    Then no request is sent
    And the node fails with an input error whose message is "The Contact in the MET Norway Weather API credential cannot be used"

  # Criterion 4, R-ID-07
  Scenario Outline: Running with a Contact the node refuses
    Given a MET Norway Weather API credential whose Contact is "<contact>"
    When the node is about to send a request to MET Norway
    Then no request is sent
    And the node fails with an input error whose message is "The Contact in the MET Norway Weather API credential cannot be used"

    Examples:
      | contact                       |
      | MyTestApp                     |
      | support@acmeweathersite.com   |
      | https://example.com/kontakt   |
      | okhttp/4.12.0                 |
      | vaerlogg                      |

  # Criterion 5, R-ID-07
  Scenario Outline: The refusal explains both accepted forms
    Given <credential>
    When the node is about to send a request to MET Norway
    Then no request is sent
    And the input error's description is exactly "Enter an email address or a web address where MET Norway can reach whoever runs this n8n instance."

    Examples:
      | credential                                                  |
      | no MET Norway Weather API credential is selected            |
      | a MET Norway Weather API credential whose Contact is "MyTestApp" |

  # Criterion 6, R-ID-08
  Scenario: A usable Contact and a 200 answer pass the test
    Given a MET Norway Weather API credential whose Contact is "https://vaerlogg.no/kontakt"
    And MET answers with test/fixtures/locationforecast/lf-status.json, served with the status and headers in test/fixtures/locationforecast/lf-status.meta.json
    When the user tests the credential
    Then exactly one request is sent
    And it is "GET https://api.met.no/weatherapi/locationforecast/2.0/status.json"
    And it has no query parameters
    And it carries "User-Agent: n8n-nodes-metno/" followed by the version, one space and "https://vaerlogg.no/kontakt"
    And the credential test passes

  # Criterion 7, R-ID-08
  Scenario Outline: A status other than 200 fails the credential test
    Given a MET Norway Weather API credential whose Contact is "https://vaerlogg.no/kontakt"
    And MET answers with status <status> and an empty body
    When the user tests the credential
    Then exactly one request is sent
    And the credential test fails

    Examples:
      | status |
      | 403    |
      | 429    |
      | 503    |

  # Criterion 8, R-ID-09
  Scenario Outline: The credential test refuses before sending
    Given a MET Norway Weather API credential whose Contact is "<contact>"
    When the user tests the credential
    Then no request is sent
    And the credential test fails

    Examples:
      | contact                       |
      | MyTestApp                     |
      | github.com/acmeweatherapp     |
      | https://vaerlogg.test         |
      | Mozilla/5.0                   |
