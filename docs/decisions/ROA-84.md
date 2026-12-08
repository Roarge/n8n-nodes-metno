# ROA-84 decisions

- The Output description keeps its present text from "Nowcast: precipitation values" on, and names Subseasonal Forecast in a sentence of its own that gives no wind direction, so no sentence holds both "Subseasonal" and "coming from" (R-AG-03).
- Risk Matrix Colour says "Choose Any for every colour", as its option list has Any as the default and no empty choice (R-AG-03).
- Offset writes the form as the node checks it, "+HH:MM or -HH:MM" (R-SM-02).
- The README gives the 429 message "Requests to MET Norway are paused until <time>" only in the 429 bullet. The message "MET Norway allows this request again at <time>" has its own bullet, stating the general cause (a request repeated before its allowed time with no stored body), with the 502, 503 and 504 hold and the over-512 kB and store-limit cases as examples (R-CA-13, R-DOC-03). This follows the review of an earlier attempt.
- Both messages give <time> in UTC, in the form YYYY-MM-DDTHH:MM:SSZ (R-DOC-03).
- Simplified and Selected Fields output give no items for a response with no features or time steps, and Raw output gives one item holding MET's answer (R-OUT-10, R-DOC-07).
- The sun events example says four items for Simplified output and one item for Raw output (R-SM-03, R-DOC-07).
- The Contact list gives the dot rule for the host with the example ops@localdomain (R-ID-04, R-DOC-01).
- The alert trigger example says one poll that finds new alerts starts the workflow once, with one item for each new alert (R-DOC-07).
