Feature: Decide whether a Contact value can be used
  MET's terms ask every client for a way to reach its operator. The node judges the Contact
  before it goes into any request.

  Scenario Outline: A web address is accepted with or without a scheme
    Given the Contact is "<contact>"
    When the node decides whether the Contact can be used
    Then the Contact is accepted

    Examples:
      | contact                      |
      | https://vaerlogg.no/kontakt  |
      | http://vaerlogg.no           |
      | vaerlogg.no                  |
      | vaerlogg.no/om-oss           |

  Scenario: An email address needs a local part and a dotted host that reaches someone
    Given these Contacts, each made of a local part, "@" and a host
      | local part | host             | outcome  |
      | drift      | vaerlogg.no      | accepted |
      | drift      | vaerlogg         | refused  |
      | drift      | mail.example.com | refused  |
      | drift      | vaerlogg.test    | refused  |
    When the node decides whether each Contact can be used
    Then each Contact gets the outcome in its row

  Scenario Outline: The trimmed Contact may hold at most 200 characters
    Given the Contact is "https://vaerlogg.no/" followed by <count> letters "a", with <pad> spaces before and after it
    When the node decides whether the Contact can be used
    Then the Contact is <outcome>

    Examples:
      | count | pad | outcome  |
      | 180   | 0   | accepted |
      | 180   | 2   | accepted |
      | 181   | 0   | refused  |

  Scenario Outline: A Contact that would not stay on one header line is refused
    Given the Contact is "https://vaerlogg.no" then <inserted> then "/kontakt"
    When the node decides whether the Contact can be used
    Then the Contact is refused

    Examples:
      | inserted                                   |
      | a tab character (U+0009)                   |
      | a line feed (U+000A)                       |
      | a carriage return and a line feed          |
      | the character U+0000                       |

  Scenario Outline: A Contact without a dotted host is refused
    Given the Contact is "<contact>"
    When the node decides whether the Contact can be used
    Then the Contact is refused

    Examples:
      | contact               |
      | vaerlogg              |
      | https://vaerlogg      |
      | n8n weather workflow  |

  Scenario Outline: An empty Contact is refused
    Given the Contact is <value>
    When the node decides whether the Contact can be used
    Then the Contact is refused

    Examples:
      | value                 |
      | the empty text        |
      | three spaces          |

  Scenario Outline: MET's examples and anything containing mytestapp or mozilla are refused
    Given the Contact is "<contact>"
    When the node decides whether the Contact can be used
    Then the Contact is refused

    Examples:
      | contact                              |
      | acmeweathersite.com                  |
      | AcmeWeatherSite.COM                  |
      | support@acmeweathersite.com          |
      | github.com/acmeweatherapp            |
      | https://mytestapp.no                 |
      | https://vaerlogg.no/MyTestApp        |
      | https://mozilla.org                  |
      | https://vaerlogg.no/mozilla-firefox  |

  Scenario Outline: A Contact equal to or starting with a banned client name and "/" is refused
    Given the Contact is "<contact>"
    When the node decides whether the Contact can be used
    Then the Contact is refused

    Examples:
      | contact         |
      | okhttp          |
      | okhttp/4.12.0   |
      | OkHttp/4.12.0   |
      | Dalvik/2.1.0    |
      | fhttp           |
      | Java/17.0.2     |
      | JAVA            |

  Scenario: An email address that starts with a banned name and "/" is refused
    Given these Contacts, each made of a local part, "@" and a host
      | local part     | host         | outcome  |
      | okhttp/drift   | vaerlogg.no  | refused  |
      | Dalvik/drift   | vaerlogg.no  | refused  |
      | java/drift     | vaerlogg.no  | refused  |
      | java           | vaerlogg.no  | accepted |
    When the node decides whether each Contact can be used
    Then each Contact gets the outcome in its row

  Scenario Outline: A banned name followed by anything other than the end or "/" does not refuse the Contact
    Given the Contact is "<contact>"
    When the node decides whether the Contact can be used
    Then the Contact is accepted

    Examples:
      | contact                   |
      | okhttp.vaerlogg.no        |
      | javavaer.no               |
      | https://vaerlogg.no/java  |

  Scenario Outline: A web address whose host reaches no person is refused
    Given the Contact is "<contact>"
    When the node decides whether the Contact can be used
    Then the Contact is refused

    Examples:
      | contact                        |
      | https://example.com/kontakt    |
      | example.net                    |
      | www.example.org                |
      | http://localhost/kontakt       |
      | vaerlogg.example               |
      | https://vaerlogg.test          |
      | vaerlogg.invalid               |
      | app.localhost                  |

  Scenario Outline: A host that is not a reserved name or one of its subdomains is accepted
    Given the Contact is "<contact>"
    When the node decides whether the Contact can be used
    Then the Contact is accepted

    Examples:
      | contact                           |
      | notexample.com                    |
      | example.com.vaerlogg.no           |
      | test.vaerlogg.no                  |
      | https://vaerlogg.no/example.com   |
