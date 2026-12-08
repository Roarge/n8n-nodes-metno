# ROA-94 decisions

- Include Geometry is shown for Weather Alert Get Examples with Output Simplified, Raw and Selected Fields, as for Get Many. It is the same parameter: one `includeGeometry` boolean, default false, with the description the issue gives. It stays in the place it has for Get Many, before Language.
- Include Geometry is not sent to MET. Get Examples keeps asking for `example.json` with `lang` only, so switching the option on or off uses the stored answer whenever the store allows it (R-CA-02, R-CA-06). The option only changes the items built from the answer.
- Raw output still holds MET's body unchanged whatever the option says (R-OUT-02), as for Get Many.
- The trigger's own Include Geometry and its description are not changed.
