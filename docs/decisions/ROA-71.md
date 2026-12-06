# ROA-71: values refused before a request follow Continue On Fail

Date: 2026-12-06

A value that the node refuses before it sends a request used to throw out of `execute`, so Continue On Fail did not apply to it and the later input items never ran. The checks of each resource's parameters now run inside a `try` in the execute loop of `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`, and a refused value gives the same `{ "error": <message> }` item, paired with its input item, as an answer from MET that fails (R-ER-11).

## 1. The checks covered by the change

The `try` covers the reading and checking of the parameters that build the request path, for every resource: the Weather Alert filters and point, the Air Quality target and variable, the Tide harbour, the Sun and Moon date and offset, and the coordinates, altitude and text forecast type of the others. The Contact check (`getContact`) stays outside it, as it reads the credential rather than a value of the item, and its failure stops the node as before.

## 2. Answers from MET and items are not covered

The answer checks after a request (failing statuses, HTML pages, unreadable bodies) and the inland check of Ocean Forecast in Simplified output keep their own handling, as ROA-68 and ROA-32 set it. This change does not alter them.

## 3. A null filter counts as left empty

The Weather Alert text reader takes an expression that resolves to null as left empty: it uses the fallback of the parameter, which is the empty text for County, Event, Incident Name and the point, so none of them is sent. A null Latitude or Longitude with the other value given is then refused as half a point (R-AL-03), with the same message as an empty one. Language keeps its fallback `en`. Other resources' parameters that resolve to null are not changed here.

## 4. The County description

The County description is the text the issue gives. It names one or two digits, the leading zero, and that an unknown county code gives no alerts (R-AL-02, R-AL-11). The validation of County is unchanged.
