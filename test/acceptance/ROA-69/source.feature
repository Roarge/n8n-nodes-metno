Feature: Weather Alert and Nowcast items carry the source details the other resources give

  All scenarios use a usable credential and one input item. Weather Alert means Weather Alert Get
  Many with Language en and Geographic Domain marine, which MET answers with
  test/fixtures/metalerts/ma-current-en-marine.json, 29 items in Simplified output. Nowcast means
  Nowcast Get with Latitude 60.3913 and Longitude 5.3221, which MET answers with
  test/fixtures/nowcast/nc-complete-bergen.json, 23 items in Simplified output. Raw output gives
  one item. A recording is served with the status and headers of its .meta.json.

  # Criterion 1 (R-OUT-04)
  Scenario Outline: fetchedAt on Weather Alert and Nowcast items
    Given <resource> with Output <output>
    And the clock reads 2026-12-03T21:20:00Z when the response is received
    And MET answers with its recording
    When the node runs
    Then every output item has source.fetchedAt denoting 2026-12-03T21:20:00Z

    Examples:
      | resource      | output     |
      | Weather Alert | Simplified |
      | Weather Alert | Raw        |
      | Nowcast       | Simplified |
      | Nowcast       | Raw        |

  # Criterion 2 (R-OUT-04)
  Scenario Outline: expires on Weather Alert and Nowcast items
    Given <resource> with Output <output>
    And MET answers with its recording
    When the node runs
    Then every output item has source.expires "<expires>"

    Examples:
      | resource      | output     | expires              |
      | Weather Alert | Simplified | 2026-12-03T21:22:06Z |
      | Weather Alert | Raw        | 2026-12-03T21:22:06Z |
      | Nowcast       | Simplified | 2026-12-03T21:19:54Z |
      | Nowcast       | Raw        | 2026-12-03T21:19:54Z |

  # Criterion 3 (R-OUT-04)
  Scenario Outline: lastModified on Weather Alert and Nowcast items
    Given <resource> with Output <output>
    And MET answers with its recording
    When the node runs
    Then every output item has source.lastModified "<last modified>"

    Examples:
      | resource      | output     | last modified        |
      | Weather Alert | Simplified | 2026-12-03T21:19:39Z |
      | Weather Alert | Raw        | 2026-12-03T21:19:39Z |
      | Nowcast       | Simplified | 2026-12-03T21:16:54Z |
      | Nowcast       | Raw        | 2026-12-03T21:16:54Z |

  # Criterion 4 (R-OUT-04)
  # Described response, not recorded: status 200, the body of the resource's recording, and only
  # the header Content-Type: application/json.
  Scenario Outline: No Expires and no Last-Modified
    Given <resource> with Output Simplified
    And MET answers with the response described above
    When the node runs
    Then every output item has source.expires null and source.lastModified null

    Examples:
      | resource      |
      | Weather Alert |
      | Nowcast       |

  # Criterion 5 (R-OUT-04)
  Scenario Outline: revalidatedAt on Weather Alert and Nowcast items
    Given <resource> with Output <output>
    And MET answers with its recording
    When the node runs
    Then every output item has source.revalidatedAt present and null

    Examples:
      | resource      | output     |
      | Weather Alert | Simplified |
      | Weather Alert | Raw        |
      | Nowcast       | Simplified |
      | Nowcast       | Raw        |

  # Criterion 6 (R-OUT-04)
  Scenario Outline: fromStore on Weather Alert and Nowcast items
    Given <resource> with Output <output>
    And MET answers with its recording
    When the node runs
    Then every output item has source.fromStore false, as a boolean

    Examples:
      | resource      | output     |
      | Weather Alert | Simplified |
      | Weather Alert | Raw        |
      | Nowcast       | Simplified |
      | Nowcast       | Raw        |

  # Criterion 7 (R-OUT-04)
  Scenario Outline: product on Weather Alert and Nowcast items
    Given <resource> with Output <output>
    And MET answers with its recording
    When the node runs
    Then every output item has source.product "<product>"

    Examples:
      | resource      | output     | product       |
      | Weather Alert | Simplified | metalerts/2.0 |
      | Weather Alert | Raw        | metalerts/2.0 |
      | Nowcast       | Simplified | nowcast/2.0   |
      | Nowcast       | Raw        | nowcast/2.0   |

  # Criterion 8 (R-OUT-04, R-OUT-05)
  Scenario Outline: The whole source of a Weather Alert or Nowcast item
    Given <resource> with Output Simplified
    And the clock reads 2026-12-03T21:20:00Z when the response is received
    And MET answers with its recording
    When the node runs
    Then the source of every output item holds exactly fetchedAt, revalidatedAt, expires, lastModified, fromStore, product, attribution and licenceUrl
    And its attribution is "Data from MET Norway"
    And its licenceUrl is "https://api.met.no/license_data.html"

    Examples:
      | resource      |
      | Weather Alert |
      | Nowcast       |
