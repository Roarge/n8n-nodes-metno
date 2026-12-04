# ROA-17 acceptance tests: Sun and Moon Offset

Files:

- `offset.feature` with `offset.steps.mts`: the scenarios of criteria 1 to 5, as the issue gives them.
- `offset-recorded.test.mts`: checks criterion 1 against the queries recorded in `test/fixtures/sunrise/sr-sun-bergen-winter.meta.json` and `sr-sun-bergen-summer.meta.json`.

## What the tests rely on

One module, `nodes/MetNorwayWeather/offset.ts`, with this named export:

```ts
import type { INode } from 'n8n-workflow';
export function prepareOffset(node: INode, offset: string): string;
```

- `offset` is the Offset exactly as the user typed it.
- On acceptance it returns synchronously the value that goes after `offset=` in the query: `+` replaced by `%2B`, `-` and the colon unchanged. So `+01:00` gives `%2B01:00` and `-05:00` gives `-05:00`.
- On refusal it throws, synchronously, an error that is an instance of `NodeOperationError` from `n8n-workflow` (not a `NodeApiError`), and returns nothing. The tests check no message text, failure cause or item index.
- The tests load the module with a dynamic `import()` of the path above, with its `.ts` extension. The function must not need anything beyond its two arguments.

## Step texts

The step files of all features are loaded together. These step texts are defined here and must not be defined again elsewhere:

- `Offset is {string}`
- `the node prepares the Offset for a request`
- `Offset is accepted`
- `the query carries {string}`
- `Offset is refused with an input error`
- `no offset is produced for a request`

## Not covered

Spaces around an Offset, the message text of a refusal and how the value is put into the request URL are not tested here. Do not pass the returned value through anything that encodes it again (such as a `qs` object), because `%2B` would go out as `%252B`.
