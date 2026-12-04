# Changelog

All notable changes to this project are recorded in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- A MET Norway Weather API credential with one required text field, Contact, which starts empty. Its test sends `GET` for the Locationforecast status and passes on a 200 answer, and it fails without sending anything when the Contact cannot be used (R-ID-01, R-ID-02, R-ID-08, R-ID-09). Before every request, a missing credential or a refused Contact stops the node with an input error that names the Contact field and says what a usable Contact looks like (R-ID-07). The node itself is not yet added.
- Altitude, when given, is rounded to the nearest whole metre, halves away from zero, and sent in whole metres. An Altitude outside -500 to 9000 after rounding, or a value that is not a finite dot-decimal number, is refused before any request, with an input error. An empty Altitude is not sent (R-CO-04). It is not yet used by a node.
- Every request will carry the User-Agent `n8n-nodes-metno/<version> <contact>`, with the version from `package.json` and the trimmed Contact (R-ID-03). The header is built but not yet sent.
- Latitude and longitude are rounded to four decimals, halves away from zero, and sent in their shortest decimal form. A latitude outside -90 to 90 or a longitude outside -180 to 180 after rounding, or a value that is not a finite dot-decimal number, is refused before any request, with an input error naming the parameter.
- Project set-up: package metadata, n8n build and lint tooling, type check, Vitest unit tests and Gherkin scenarios, a guard that blocks network access in tests, CI, a pull request guard, a publish workflow (disabled for now) and contributor instructions. The package contains no node yet.
- The specification in `docs/specification.md`, its requirements in `docs/requirements.md`, and responses recorded from the MET Norway Weather API in `test/fixtures/`. Pull requests cannot change them.
- The pull request guard rejects a file that a tool would load in place of a protected configuration file, and rejects submodules and git hooks.
- The pull request guard rejects files that coding agents and editors read as instructions or settings.
- A check that decides whether a Contact can be used: an email address or a web address with a dotted host, at most 200 characters, on one line, and not an example host, one of MET's example contacts, or a banned client name (R-ID-04 to R-ID-06). The credential does not use it yet.
- The Offset check for the sun and moon operations: the Offset must be `+HH:MM` or `-HH:MM` from `-12:00` to `+15:00`. `-00:00` and any other form are refused before a request is made, and a `+` is sent as `%2B`.
- The request transport sends every request by GET to `https://api.met.no/weatherapi/`, with `Accept-Encoding: gzip, deflate` and the User-Agent built from the Contact (R-REQ-01, R-REQ-02). Requests of one execution run one at a time, at least 200 ms apart from start to start (R-REQ-04). A request is never sent again on the node's own account (R-REQ-05). It is not yet used by a node.
- The MET Norway Weather node with the resource Forecast and the operation Get. It takes Latitude, Longitude and an optional Altitude, and Detail (Compact by default, or Complete). Each input item sends one Locationforecast request, and with Output Raw the item holds MET's answer unchanged as `data`, with `source` (R-FC-01, R-OUT-02). The node is listed in the package and lint runs in strict mode (R-REL-03).
- With Output set to Simplified, Forecast Get gives one item per time step in MET's order, with `time`, `latitude`, `longitude`, `altitude` (when MET gives one), `updated_at`, the values named by their path inside the step (such as `next_6_hours_precipitation_amount`), `units` for the values that have a unit, and `source` with attribution and licence. A value MET does not send is absent from the item, and symbol codes are kept as sent (R-FC-02, R-FC-03, R-FC-04, R-FC-05, R-OUT-07, R-OUT-08, R-OUT-09). Output still defaults to Raw.
