# ROA-10 acceptance tests: rounding and checking Altitude

Files:

- `altitude.feature` with `altitude.steps.mts`: the scenarios of criteria 1 to 5, as the issue gives them.
- `altitude-recorded.test.mts`: checks criterion 1 against the query `altitude=12` recorded in `test/fixtures/locationforecast/lf-compact-bergen.meta.json`.

## What the tests rely on

One module, `nodes/MetNorwayWeather/altitude.ts`, with this named export:

```ts
import type { INode } from 'n8n-workflow';
export function prepareAltitude(node: INode, altitude: number | string | undefined): string | undefined;
```

- The parameters may accept a wider type, but they must accept these.
- Numbers come in as JavaScript numbers parsed from the scenario text, such as `12.5` or `-500.4`. Text (criterion 5) comes in as a string exactly as written: `12,5`.
- An Altitude that is not set comes in as `undefined`. The function then returns `undefined` and does not throw.
- Accepted: the function returns, synchronously, the text that goes after `altitude=` in the query, in whole metres with no decimal point, such as `12`, `-4` or `9000`.
- Refused: the function throws synchronously and returns nothing. The thrown value must be an instance of `NodeError` from `n8n-workflow` and must not be an instance of `NodeApiError`. `NodeOperationError` is one class that meets this. The tests check no message text, failure cause or item index.
- The tests load the module with a dynamic `import()` of the path above, with its `.ts` extension. The function must not need anything beyond its two arguments.

## Step texts

The step files of all features are loaded together. These step texts are defined here and must not be defined again elsewhere:

- `Altitude is <number>` (a regular expression for an optional minus sign, digits and an optional dot-decimal fraction)
- `Altitude is the text {string}`
- `Altitude is not set`
- `the node prepares the altitude for a request`
- `Altitude is accepted`
- `the altitude sent is {string}`
- `Altitude is refused with an input error`
- `no altitude text is produced for a request`
- `nothing is refused`
- `no altitude is produced for the request`

## Not covered

Which operations offer Altitude, where `altitude` goes in their query, the parameter description, and the message text of a refusal are left to other issues.
