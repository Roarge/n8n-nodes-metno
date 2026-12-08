# ROA-36: the README for users of the package

Decisions made while writing the README (R-DOC-01 to R-DOC-07).

- The README is written for the operator who installs the node. It names the three parts of the package (the action node, the alert trigger and the credential) and states the independence line from R-DOC-05 near the top and again in the licence section.
- The Contact section lists the refused forms as the credential code refuses them, including MET's three example contacts and the reserved hosts `example.net` and `example.org`, which the code also refuses.
- The traffic section gives the intervals, pauses, size limits and messages from section 6 and section 9 of the specification, and the known limits of section 16 with the store explanation. Where the specification leaves the message time open, the README shows `<time>`.
- Schedules and retries advise random minutes and warn against Retry On Fail with short waits. The 403 case is stated as no pause, which section 9 sets out.
- The alert trigger's first-poll behaviour and the 10-minute floor are described as section 10 gives them. The examples use the field labels the node shows (Latitude, Longitude, County, Geographic Domain, Include Alerts Active at Start, Date, Offset).
- The package is not yet published on npm, so the README gives no install command from npm. Installation is left for ROA-37 with the release settings.
