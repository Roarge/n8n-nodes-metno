# ROA-9 acceptance tests: rounding and checking latitude and longitude

Files: `coordinates.feature` (the scenarios of the issue, unchanged) and `coordinates.steps.mts` (their step definitions).

## What the tests rely on

- Module: `nodes/MetNorwayWeather/coordinates.ts`. The steps load it with a dynamic `import()` when the When step runs.
- Named export: `prepareCoordinates`.
- Signature: `prepareCoordinates(node: INode, latitude: number | string, longitude: number | string): { latitude: string; longitude: string }`. `INode` is the type from `n8n-workflow`. The parameters may accept a wider type, but they must accept `number | string`.
- Numbers come in as JavaScript numbers parsed from the scenario text, `-0` included. Text values (scenario 6) come in as strings, exactly as written: `59,9139`, `sixty`, `Infinity`, `NaN` and `59.9139`.
- Accepted: the function returns, and `latitude` and `longitude` are exactly the texts that go into the query. The sea point test checks that `` `lat=${latitude}&lon=${longitude}` `` equals the query recorded in `test/fixtures/oceanforecast/of-complete-sea.meta.json`.
- Refused: the function throws and returns nothing. The thrown value must be an instance of `NodeError` from `n8n-workflow`, must not be an instance of `NodeApiError`, and its `message` must contain `Latitude` or `Longitude`, whichever was refused. `NodeOperationError` is one class that meets this. The tests check nothing else about the error.
- When a scenario names only one coordinate, the steps use `59.9139` for the latitude or `10.7522` for the longitude.

## Version 2

`tests/ROA-9/v2` drops the row `0.0000004 | 0` from criterion 3. JavaScript writes that number as `4e-7`, and how a coordinate number in exponent form is handled moves to ROA-105.
