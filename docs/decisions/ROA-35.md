# ROA-35: the node as an AI agent tool, with clear English wording

Decisions made for this issue, with the reason for each.

- **Forecast wind direction** is explained in the description of Detail, which is shown only for Forecast Get. Detail is the only parameter of that operation that is not shared with other resources, so the note is scoped to Forecast.
- **Nowcast, Ocean Forecast and wind notes** sit in the description of Output. Latitude, Longitude and Altitude are shared by several resources, and Output is the only parameter shown for Nowcast Get and Ocean Forecast Get that could hold the text. The note names each resource it applies to. This is a known cost: Output is shown for every resource that has it. A split by resource would need one Output parameter for each resource, which this issue does not take on.
- **Area Class names** are English: Basic Statistical Unit, County, Municipality and Subdistrict. The values stay as MET spells them, so requests are unchanged. MET's Norwegian word is in each option description.
- **Missing Nowcast value** is described as "no value given, not zero", because the node passes on the values MET gives and does not fill gaps.
- **Offset** placeholder and description use +hh:mm or -hh:mm, the shape the node accepts.
- **Unrecognised path** description now says "If MET Norway still does not recognise the path, it may have changed its API" instead of "the problem remains", to keep the word rule of R-UI-03 for every message.
