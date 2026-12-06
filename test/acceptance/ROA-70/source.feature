Feature: Sun and Moon items carry the source details the other resources give

  All scenarios use a usable credential and one input item. Sun means Get Sun Events with
  Latitude 60.3913, Longitude 5.3221, Date 2026-12-04 and Offset +01:00, which MET answers with
  test/fixtures/sunrise/sr-sun-bergen-winter.json. Moon means Get Moon Events with the same
  Latitude, Longitude, Date and Offset, which MET answers with
  test/fixtures/sunrise/sr-moon-bergen-winter.json. Each gives 4 items in Simplified output and
  one in Raw output. A recording is served with the status and headers of its .meta.json.

  # Criterion 1 (R-OUT-04)
  Scenario Outline: fetchedAt on sun and moon items
    Given <operation> with Output <output>
    And the clock reads 2026-12-03T21:21:00Z when the response is received
    And MET answers with its recording
    When the node runs
    Then every output item has source.fetchedAt denoting 2026-12-03T21:21:00Z

    Examples:
      | operation | output     |
      | Sun       | Simplified |
      | Sun       | Raw        |
      | Moon      | Simplified |
      | Moon      | Raw        |

  # Criterion 2 (R-OUT-04)
  Scenario Outline: expires on sun and moon items
    Given <operation> with Output <output>
    And MET answers with its recording
    When the node runs
    Then every output item has source.expires "<expires>"

    Examples:
      | operation | output     | expires              |
      | Sun       | Simplified | 2026-12-03T21:26:57Z |
      | Sun       | Raw        | 2026-12-03T21:26:57Z |
      | Moon      | Simplified | 2026-12-03T21:26:45Z |
      | Moon      | Raw        | 2026-12-03T21:26:45Z |

  # Criterion 3 (R-OUT-04)
  Scenario Outline: lastModified on sun and moon items
    Given <operation> with Output <output>
    And MET answers with its recording
    When the node runs
    Then every output item has source.lastModified "<last modified>"

    Examples:
      | operation | output     | last modified        |
      | Sun       | Simplified | 2026-12-03T21:20:09Z |
      | Sun       | Raw        | 2026-12-03T21:20:09Z |
      | Moon      | Simplified | 2026-12-03T21:20:16Z |
      | Moon      | Raw        | 2026-12-03T21:20:16Z |

  # Criterion 4 (R-OUT-04)
  # Described response, not recorded: status 200, the body of the operation's recording, and only
  # the header Content-Type: application/json.
  Scenario Outline: No Expires and no Last-Modified
    Given <operation> with Output Simplified
    And MET answers with the response described above
    When the node runs
    Then every output item has source.expires null and source.lastModified null

    Examples:
      | operation |
      | Sun       |
      | Moon      |

  # Criterion 5 (R-OUT-04)
  Scenario Outline: revalidatedAt on sun and moon items
    Given <operation> with Output <output>
    And MET answers with its recording
    When the node runs
    Then every output item has source.revalidatedAt present and null

    Examples:
      | operation | output     |
      | Sun       | Simplified |
      | Sun       | Raw        |
      | Moon      | Simplified |
      | Moon      | Raw        |

  # Criterion 6 (R-OUT-04)
  Scenario Outline: fromStore on sun and moon items
    Given <operation> with Output <output>
    And MET answers with its recording
    When the node runs
    Then every output item has source.fromStore false, as a boolean

    Examples:
      | operation | output     |
      | Sun       | Simplified |
      | Sun       | Raw        |
      | Moon      | Simplified |
      | Moon      | Raw        |

  # Criterion 7 (R-OUT-04)
  Scenario Outline: product on sun and moon items
    Given <operation> with Output <output>
    And MET answers with its recording
    When the node runs
    Then every output item has source.product "sunrise/3.0"

    Examples:
      | operation | output     |
      | Sun       | Simplified |
      | Sun       | Raw        |
      | Moon      | Simplified |
      | Moon      | Raw        |

  # Criterion 8 (R-OUT-04, R-OUT-05, R-OUT-06)
  Scenario Outline: The whole source of a simplified sun or moon item
    Given <operation> with Output Simplified
    And MET answers with its recording
    When the node runs
    Then the source of every output item holds exactly fetchedAt, revalidatedAt, expires, lastModified, fromStore, product, attribution, licenceUrl, derived and derivedNote
    And its attribution is "Data from MET Norway" and its licenceUrl is "https://api.met.no/license_data.html"
    And its derived is exactly ["timeUtc"]
    And its derivedNote is "Values in the derived fields are computed by n8n-nodes-metno and are not the responsibility of MET Norway."

    Examples:
      | operation |
      | Sun       |
      | Moon      |

  # Criterion 8 (R-OUT-04, R-OUT-05, R-OUT-06)
  # A raw item holds MET's body unchanged and no timeUtc, so its source names no derived field.
  Scenario Outline: The whole source of a raw sun or moon item
    Given <operation> with Output Raw
    And MET answers with its recording
    When the node runs
    Then the source of the output item holds exactly fetchedAt, revalidatedAt, expires, lastModified, fromStore, product, attribution and licenceUrl
    And it holds neither derived nor derivedNote

    Examples:
      | operation |
      | Sun       |
      | Moon      |
