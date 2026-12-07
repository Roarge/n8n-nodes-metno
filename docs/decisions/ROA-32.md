# ROA-32: Output choices and Continue On Fail across every operation

Date: 2026-12-07

The one Output parameter is shown for every resource and operation that has output (R-OUT-01), in `nodes/MetNorwayWeather/MetNorwayWeather.node.ts`. The field selection is in `nodes/MetNorwayWeather/selectFields.ts`, and its unit tests are in `test/selected-fields.test.mts`. The acceptance tests are in `test/acceptance/ROA-32/`.

## 1. One Output parameter, Simplified by default

Every resource and operation with output shows the same Output parameter, with the choices Simplified (`simplified`), Raw (`raw`) and Selected Fields (`selectedFields`), in that order, and Simplified as its default. The Weather Alert Get Many parameter that the node had of its own is merged into it. The default changes from Raw to Simplified for every resource, as the issue asks. A workflow that relied on Raw by default must now choose Raw.

## 2. The Fields parameter

Fields is a plain text parameter named `fields`, shown only with Output Selected Fields. Its value is a list of names separated by commas. The issue leaves the form open, and a text list is the form that the node's other text lists take and that an AI agent can fill in. Names are split on commas and trimmed, and empty names are dropped.

## 3. What Selected Fields keeps

Each simplified item keeps only the named fields that it has, in the order of the names, and gets its `source` as any item does. A named field that an item does not have is left out, not given as null, so MET's absent values stay absent (R-OUT-03). A null value that the simplified item holds is kept.

An empty Fields list gives items that hold only `source`. The issue does not decide this, so the choice is made here: it keeps the number of items the same as Simplified, and a workflow can still see the source of each item. A name that no simplified item has is left out, as above.

## 4. Answers with no body

An answer whose body is empty gives no items in any output (R-OUT-10). This covers a 204 and a 200 with an empty body. A 204 was refused as an unexpected status before; it is now a successful answer with no body, so the node does not stop with an error. Raw output of such an answer gives no item either, so that n8n's Always Output Data can handle "nothing to report".

## 5. Ocean Forecast on land under Continue On Fail

The land answer is an input error in Simplified and Selected Fields (R-OC-02). With Continue On Fail on, it now gives an error item paired with its input item, and the run goes on, as the other input errors do (R-ER-11). With Continue On Fail off it still stops the node as before. Raw output keeps the answer as it is.

## 6. Pairing

Items from an answer are paired with their input item, and so are error items (R-OUT-12). The node already did this; the acceptance tests confirm it for several inputs.
